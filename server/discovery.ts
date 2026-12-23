import crypto from 'node:crypto';
import { deduplicateOpportunities } from './dedupe.ts';
import { fetchPublicPageRespectful } from './fetcher.ts';
import {
  extractTextAndCitations,
  GEMINI_MODEL,
  getGeminiClient,
  safeParseJson,
  withRetry,
  withTimeout,
} from './gemini.ts';
import {
  extractHostname,
  isOfficialSourceUrl,
  selectSourceBatch,
} from './sources.ts';
import { discoverFromOpenWeb, type LiveWebCandidate } from './openWebDiscovery.ts';
import {
  readStore,
  writeStore,
  type DiscoveryRunLog,
  type ServerOpportunity,
} from './store.ts';

export interface DiscoveryInput {
  kinds: string[];
  level: string;
  dest: string[];
  q: string;
  minMatch: number;
  profile: {
    name?: string;
    country?: string;
    city?: string;
    nationality?: string;
    languages?: string;
    school?: string;
    course?: string;
    gpa?: string;
    gradYear?: string;
    testScores?: string;
    skills?: string;
    interests?: string;
    careerGoals?: string;
    financialNeed?: string;
    availability?: string;
    bio?: string;
  };
  sources: Array<{ id: string; name: string; url: string; enabled: boolean }>;
  existingUrls: string[];
  existingTitles: string[];
  trigger?: 'manual' | 'scheduled' | 'onboarding';
}

interface RawDiscoveredItem {
  title?: string;
  provider?: string;
  category?: string;
  amount?: string;
  deadline?: string;
  url?: string;
  tier?: string;
  match?: number;
  fit?: string[];
  watch?: string;
  minutes?: number;
  req?: Array<{ k?: string; l?: string; t?: string }>;
}

const KNOWN_REQ_TYPES = new Map<string, 'text' | 'textarea' | 'file'>([
  ['name', 'text'],
  ['email', 'text'],
  ['phone', 'text'],
  ['country', 'text'],
  ['school', 'text'],
  ['course', 'text'],
  ['gpa', 'text'],
  ['bio', 'textarea'],
  ['statement', 'textarea'],
  ['essay', 'textarea'],
  ['skills', 'textarea'],
  ['cv', 'file'],
  ['resume', 'file'],
  ['transcript', 'file'],
  ['id', 'file'],
  ['passport', 'file'],
  ['letter', 'file'],
  ['recommendation', 'file'],
]);

function sanitizeRequirements(
  rawReq: RawDiscoveredItem['req']
): Array<{ k: string; l: string; t: 'text' | 'textarea' | 'file' }> {
  if (!Array.isArray(rawReq) || rawReq.length === 0) {
    return [
      { k: 'name', l: 'Full name', t: 'text' },
      { k: 'email', l: 'Email', t: 'text' },
      { k: 'cv', l: 'CV or résumé', t: 'file' },
      { k: 'transcript', l: 'Academic transcript', t: 'file' },
    ];
  }
  const seen = new Set<string>();
  const out: Array<{ k: string; l: string; t: 'text' | 'textarea' | 'file' }> = [];

  for (const r of rawReq.slice(0, 7)) {
    const label = String(r?.l || r?.k || '').trim();
    if (!label) continue;
    const rawKey = String(r?.k || label)
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32);
    const key = rawKey || `req_${out.length + 1}`;
    if (!key || seen.has(key)) continue;
    seen.add(key);

    // Infer clean field type even if model puts descriptive text in `t`
    const rawType = String(r?.t || '').toLowerCase();
    const labelLower = label.toLowerCase();
    let type: 'text' | 'textarea' | 'file' = 'text';
    if (
      rawType === 'file' ||
      /\b(cv|resume|résumé|transcript|passport|id|certificate|letter|upload|pdf)\b/.test(
        `${key} ${labelLower}`
      )
    ) {
      type = 'file';
    } else if (
      rawType === 'textarea' ||
      /\b(essay|statement|bio|motivation|proposal|experience|skills|description)\b/.test(
        `${key} ${labelLower}`
      )
    ) {
      type = 'textarea';
    } else if (KNOWN_REQ_TYPES.has(key)) {
      type = KNOWN_REQ_TYPES.get(key)!;
    }

    const displayLabel =
      rawType &&
      rawType !== 'text' &&
      rawType !== 'textarea' &&
      rawType !== 'file' &&
      rawType.length <= 60 &&
      !label.toLowerCase().includes(rawType)
        ? `${label}: ${String(r?.t).trim()}`
        : label;

    out.push({ k: key, l: displayLabel.slice(0, 72), t: type });
  }
  return out;
}

const BLOCKED_PLACEHOLDER_HOSTS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  'your-site.com',
  'yoursite.com',
  'placeholder.com',
]);

function sanitizeHttpUrl(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (!host.includes('.')) return null;
    if (
      BLOCKED_PLACEHOLDER_HOSTS.has(host) ||
      host.endsWith('.local') ||
      host.endsWith('.invalid') ||
      host.endsWith('.example')
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function normalizeDate(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || /rolling|varies|check|tbd|unknown|n\/a|ongoing|open/i.test(trimmed)) {
    return '';
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return '';
  const d = new Date(parsed);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate()
  ).padStart(2, '0')}`;
}

function clampTier(rawTier?: string, match = 75): 'strong' | 'good' | 'stretch' {
  if (rawTier === 'strong' || rawTier === 'good' || rawTier === 'stretch') return rawTier;
  if (match >= 85) return 'strong';
  if (match >= 72) return 'good';
  return 'stretch';
}

function buildCandidateRankingPrompt(
  input: DiscoveryInput,
  categories: string[],
  candidates: LiveWebCandidate[]
): string {
  const today = new Date().toISOString().slice(0, 10);
  const compactCandidates = candidates.map((c, idx) => ({
    id: idx + 1,
    title: c.title,
    provider: c.provider,
    category: c.categoryHint,
    amount: c.amount,
    deadline: c.deadlineHint,
    url: c.url,
    source: c.sourceName,
    summary: c.summary,
  }));

  return `Today is ${today}. Below are REAL, LIVE opportunities fetched just now from open-web feeds and public APIs across the web. Pick the 6 to 8 BEST, most relevant individual opportunities for this student and extract clean structured entries.

Student profile:
- Level: ${input.level || 'Undergraduate'}
- Country: ${input.profile.country || 'Nigeria'}${input.profile.city ? ` (${input.profile.city})` : ''}
- Nationality: ${input.profile.nationality || input.profile.country || 'Not specified'}
- Languages: ${input.profile.languages || 'Not specified'}
- School: ${input.profile.school || 'Not specified'}
- Course: ${input.profile.course || 'Not specified'}
- Graduation year: ${input.profile.gradYear || 'Not specified'}
- GPA: ${input.profile.gpa || 'Not specified'}
- Test scores: ${input.profile.testScores || 'Not specified'}
- Skills: ${input.profile.skills || 'Not specified'}
- Interests: ${input.profile.interests || 'Not specified'}
- Funding preference: ${input.profile.financialNeed || 'Any'}
- Availability: ${input.profile.availability || 'Not specified'}
- Career goals: ${input.profile.careerGoals || input.profile.bio || 'Not specified'}
- Requested categories: ${categories.join(', ')}
- Preferred locations: ${input.dest.length > 0 ? input.dest.join(', ') : 'Anywhere'}
- Extra notes / focus: ${input.q || 'None'}

Live candidate list:
${JSON.stringify(compactCandidates, null, 2)}

Return ONLY a valid JSON array (no extra prose) where each item has:
{
  "title": "Exact program or role name copied from candidate",
  "provider": "Official organization or company name",
  "category": "Best matching category (Scholarships, Internships, SIWES placements, Fellowships, Grants, Competitions, Hackathons, Graduate programmes, Entry-level jobs, Research opportunities)",
  "amount": "Exact amount/prize/salary from candidate or 'See site'",
  "deadline": "YYYY-MM-DD ONLY if clearly present in candidate, otherwise ''",
  "url": "EXACT url copied verbatim from the chosen candidate above",
  "tier": "strong | good | stretch",
  "match": 60-96 integer fit score for this student,
  "fit": ["short reason grounded in student profile & candidate 1", "short reason 2"],
  "watch": "Eligibility caveat or ''",
  "minutes": 15-35 integer prep estimate,
  "req": [
    { "k": "name|email|school|course|gpa|bio|cv|transcript|id|skills|custom_key", "l": "Practical requirement", "t": "text|textarea|file" }
  ]
}
STRICT RULES:
- ONLY select items from the candidate list above. Copy each item's exact "url" verbatim — NEVER invent, alter, or fabricate URLs, titles, deadlines, or funding amounts.
- Skip generic roundup posts like "New Scholarships in X, Y, Z" if individual opportunities exist.
- Prefer diversity across providers/sources so the student discovers fresh opportunities.
- Include 3 to 5 clear, practical requirements per opportunity.`;
}

function buildFallbackUrlContextPrompt(
  input: DiscoveryInput,
  categories: string[],
  sourceBatch: Array<{ name: string; url: string }>
): string {
  const today = new Date().toISOString().slice(0, 10);
  const excludeList = input.existingTitles.slice(0, 25).join('; ');
  return `Today is ${today}. Inspect these official opportunity portals and extract 5 to 6 real opportunities:
${sourceBatch.map((s) => `- ${s.name}: ${s.url}`).join('\n')}
Student: ${input.level || 'Undergraduate'}, ${input.profile.country || 'Nigeria'}, ${input.profile.course || 'Not specified'}, categories: ${categories.join(', ')}, focus: ${input.q || 'None'}.
${excludeList ? `Skip already saved titles: ${excludeList}` : ''}
Return ONLY a JSON array of {title, provider, category, amount, deadline (YYYY-MM-DD or ""), url, tier, match, fit (2-3 strings), watch, minutes, req (3-5 {k,l,t})}. Never invent URLs, amounts, or deadlines.`;
}

let scanInFlight = false;
let scanStartedAt = 0;

export function isScanRunning(): boolean {
  // Auto-release stale lock if anything ever hung past 65s
  if (scanInFlight && Date.now() - scanStartedAt > 65_000) {
    scanInFlight = false;
  }
  return scanInFlight;
}

export async function runDiscoveryScan(
  input: DiscoveryInput
): Promise<{
  items: ServerOpportunity[];
  run: DiscoveryRunLog;
}> {
  if (isScanRunning()) {
    const err = new Error(
      'A discovery search is already running. Please wait a few seconds.'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 429;
    err.code = 'SCAN_IN_PROGRESS';
    throw err;
  }

  scanInFlight = true;
  scanStartedAt = Date.now();
  const startedAt = new Date().toISOString();
  const categories =
    input.kinds && input.kinds.length > 0
      ? input.kinds
      : [
          'Scholarships',
          'Internships',
          'SIWES placements',
          'Fellowships',
          'Grants',
          'Competitions',
          'Hackathons',
          'Graduate programmes',
          'Entry-level jobs',
          'Research opportunities',
        ];

  const store = readStore();
  const runId = 'run_' + crypto.randomBytes(5).toString('hex');

  try {
    const ai = getGeminiClient();

    // Step 1: Discover fresh, real opportunities across live open-web feeds & public APIs (fast, zero search quota!)
    const { candidates } = await discoverFromOpenWeb({
      kinds: categories,
      level: input.level,
      dest: input.dest,
      q: input.q,
      profile: input.profile,
      existingUrls: input.existingUrls,
      existingTitles: input.existingTitles,
    });

    const allowedCandidateUrls = new Map<string, LiveWebCandidate>();
    for (const c of candidates) {
      allowedCandidateUrls.set(c.url.toLowerCase(), c);
    }

    let rawList: RawDiscoveredItem[] = [];
    let safeCitations: Array<{ url: string; title: string }> = [];

    if (candidates.length > 0) {
      // Step 2: Fast grounded Gemini ranking & requirement extraction strictly from the verified live candidates
      const prompt = buildCandidateRankingPrompt(input, categories, candidates);
      const interaction = await withRetry(
        () =>
          withTimeout(
            ai.interactions.create({
              model: GEMINI_MODEL,
              input: prompt,
              system_instruction:
                'You are Vigil, a strict, zero-hallucination opportunity curator. Select and enrich ONLY items from the provided live candidate list. Copy each candidate URL verbatim. Always output ONLY a valid JSON array.',
              store: false,
            }),
            20_000,
            'Opportunity ranking'
          ),
        1,
        400
      );
      const { text } = extractTextAndCitations(interaction);
      const parsed = safeParseJson<RawDiscoveredItem[] | { items?: RawDiscoveredItem[] }>(text);
      rawList = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.items)
          ? parsed.items
          : [];
    }

    // Step 3: If live open-web feeds returned too few items, supplement with optional user-saved sources via url_context
    const enabledCustom = (input.sources || []).filter((s) => s.enabled);
    if (rawList.length < 3 && enabledCustom.length > 0) {
      const sourceBatch = selectSourceBatch({
        categories,
        destinations: input.dest,
        customSources: enabledCustom,
        runIndex: store.runs.filter((r) => r.status === 'ok').length,
        batchSize: 5,
      });
      const fallbackInteraction = await withTimeout(
        ai.interactions.create({
          model: GEMINI_MODEL,
          input: buildFallbackUrlContextPrompt(input, categories, sourceBatch),
          system_instruction:
            'Extract ONLY real opportunities verified from the provided URLs. Never invent titles, URLs, deadlines, or amounts. Output ONLY a valid JSON array.',
          tools: [{ type: 'url_context' }],
          store: false,
        }),
        22_000,
        'Saved source check'
      );
      const { text: fbText, citations: fbCitations } = extractTextAndCitations(fallbackInteraction);
      const fbParsed = safeParseJson<RawDiscoveredItem[] | { items?: RawDiscoveredItem[] }>(fbText);
      const fbList = Array.isArray(fbParsed)
        ? fbParsed
        : Array.isArray(fbParsed?.items)
          ? fbParsed.items
          : [];
      rawList = [...rawList, ...fbList];
      safeCitations = fbCitations
        .map((c) => ({ url: sanitizeHttpUrl(c.url), title: (c.title || '').toLowerCase() }))
        .filter((c): c is { url: string; title: string } => Boolean(c.url));
      for (const s of sourceBatch) {
        const clean = sanitizeHttpUrl(s.url);
        if (clean) safeCitations.push({ url: clean, title: s.name.toLowerCase() });
      }
    }

    const now = Date.now();
    const mapped: ServerOpportunity[] = [];
    const seenMappedUrls = new Set<string>();

    for (const raw of rawList) {
      const title = String(raw?.title || '').trim();
      const provider = String(raw?.provider || '').trim();
      if (!title || !provider) continue;

      const candidateUrl = sanitizeHttpUrl(raw.url);
      if (!candidateUrl && candidates.length > 0) continue;

      // When ranking open-web candidates, enforce exact match against verified live URLs or url_context citations
      const liveMatch = candidateUrl ? allowedCandidateUrls.get(candidateUrl.toLowerCase()) : undefined;
      const citationMatch =
        candidateUrl &&
        safeCitations.some(
          (c) =>
            c.url.toLowerCase() === candidateUrl.toLowerCase() ||
            extractHostname(c.url) === extractHostname(candidateUrl)
        );
      if (!liveMatch && !citationMatch) continue;

      const resolvedUrl = liveMatch?.url || candidateUrl!;
      if (seenMappedUrls.has(resolvedUrl.toLowerCase())) continue;
      seenMappedUrls.add(resolvedUrl.toLowerCase());

      const match = Math.max(0, Math.min(100, Math.round(Number(raw.match) || 76)));
      const req = sanitizeRequirements(raw.req);

      mapped.push({
        id: 'opp_' + crypto.randomBytes(5).toString('hex'),
        title: (liveMatch?.title || title).slice(0, 140),
        provider: provider.slice(0, 120),
        category: String(raw.category || liveMatch?.categoryHint || categories[0] || 'Opportunities').slice(0, 60),
        amount: String(raw.amount || liveMatch?.amount || 'See site').slice(0, 80),
        deadline: normalizeDate(raw.deadline || liveMatch?.deadlineHint),
        url: resolvedUrl,
        tier: clampTier(raw.tier, match),
        match,
        fit: Array.isArray(raw.fit)
          ? raw.fit.map((s) => String(s).trim()).filter(Boolean).slice(0, 3)
          : ['Discovered via live open-web search'],
        watch: String(raw.watch || '').trim().slice(0, 220),
        minutes: Math.max(5, Math.min(90, Math.round(Number(raw.minutes) || 20))),
        req,
        isOfficialSource: isOfficialSourceUrl(resolvedUrl, provider),
        sourceVerified: true,
        discoveredAt: new Date(now).toISOString(),
        createdAt: now - mapped.length * 1000,
      });
    }

    if (mapped.length === 0) {
      throw new Error(
        'No new verified opportunities matched this search right now. Try broadening your filters or focus keywords.'
      );
    }

    const clientBaseline = [
      ...input.existingUrls.map((u, idx) => ({
        id: `c_url_${idx}`,
        title: input.existingTitles[idx] || '',
        provider: '',
        url: u,
      })),
      ...input.existingTitles.map((t, idx) => ({
        id: `c_title_${idx}`,
        title: t,
        provider: '',
        url: input.existingUrls[idx] || `https://existing.local/${idx}`,
      })),
    ];

    // Enforce minimum match threshold when explicitly set (fallback to top scored items only if all fall below)
    const minMatchThreshold = Math.max(0, Math.min(95, Number(input.minMatch) || 0));
    const aboveThreshold =
      minMatchThreshold > 0
        ? mapped.filter((item) => item.match >= minMatchThreshold)
        : mapped;
    const categoryFiltered =
      input.kinds && input.kinds.length > 0 && aboveThreshold.length > 0
        ? aboveThreshold.filter((item) => {
            const cat = (item.category || '').toLowerCase();
            return input.kinds.some((k) => {
              const token = k.toLowerCase().split(' ')[0];
              return !cat || cat.includes(token) || token.includes(cat.split(' ')[0]);
            });
          })
        : aboveThreshold;
    const candidatePool =
      categoryFiltered.length > 0
        ? categoryFiltered
        : aboveThreshold.length > 0
          ? aboveThreshold
          : mapped.sort((a, b) => b.match - a.match);

    const { unique, duplicatesRemoved } = deduplicateOpportunities(
      candidatePool,
      clientBaseline
    );
    const { unique: newForStore } = deduplicateOpportunities(unique, store.discovered);
    const officialCount = unique.filter((i) => i.isOfficialSource).length;

    const runLog: DiscoveryRunLog = {
      id: runId,
      startedAt,
      finishedAt: new Date().toISOString(),
      trigger: input.trigger || 'manual',
      status: 'ok',
      foundCount: mapped.length,
      newCount: unique.length,
      duplicatesRemoved,
      officialCount,
      categoriesSearched: categories,
    };

    store.discovered = [...newForStore, ...store.discovered].slice(0, 250);
    store.runs = [runLog, ...store.runs].slice(0, 30);
    store.config.lastRunAt = runLog.finishedAt;
    writeStore(store);

    return { items: unique, run: runLog };
  } catch (err) {
    const runLog: DiscoveryRunLog = {
      id: runId,
      startedAt,
      finishedAt: new Date().toISOString(),
      trigger: input.trigger || 'manual',
      status: 'error',
      foundCount: 0,
      newCount: 0,
      duplicatesRemoved: 0,
      officialCount: 0,
      categoriesSearched: categories,
      error: err instanceof Error ? err.message : 'Discovery failed',
    };
    store.runs = [runLog, ...store.runs].slice(0, 30);
    writeStore(store);
    throw err;
  } finally {
    scanInFlight = false;
  }
}

export interface FormInspectionResult {
  url: string;
  finalUrl: string;
  title?: string;
  formScanStatus: 'verified_html' | 'external_form' | 'js_challenge' | 'needs_browser_scan';
  notice: string;
  fields: Array<{
    k: string;
    l: string;
    t: 'text' | 'textarea' | 'file' | 'select';
    required?: boolean;
    options?: string[];
  }>;
  applyLinks: string[];
}

export async function inspectOpportunityForm(rawUrl: string): Promise<FormInspectionResult> {
  const cleanUrl = sanitizeHttpUrl(rawUrl);
  if (!cleanUrl) {
    const err = new Error('Please provide a valid HTTP or HTTPS URL.') as Error & {
      statusCode?: number;
    };
    err.statusCode = 400;
    throw err;
  }

  const fetched = await fetchPublicPageRespectful(cleanUrl);
  const finalUrl = fetched.finalUrl || cleanUrl;

  if (fetched.isJsChallenge) {
    return {
      url: cleanUrl,
      finalUrl,
      title: fetched.title,
      formScanStatus: 'js_challenge',
      notice:
        fetched.reason ||
        'This site uses a browser security checkpoint (JavaScript verification) that blocks direct HTTP reading. Use Scan in browser (Playwright) or open the portal directly.',
      fields: [],
      applyLinks: [],
    };
  }

  const directFields = (fetched.formFields || []).map((f) => ({
    k: f.k,
    l: f.l,
    t: f.t,
    ...(f.required ? { required: true } : {}),
    ...(f.options && f.options.length > 0 ? { options: f.options } : {}),
  }));

  if (directFields.length > 0) {
    return {
      url: cleanUrl,
      finalUrl,
      title: fetched.title,
      formScanStatus: 'verified_html',
      notice: `Found ${directFields.length} real form field${directFields.length === 1 ? '' : 's'} on this page.`,
      fields: directFields,
      applyLinks: fetched.applyLinks || [],
    };
  }

  const applyLinks = fetched.applyLinks || [];
  if (applyLinks.length > 0) {
    const firstApplyUrl = sanitizeHttpUrl(applyLinks[0]);
    if (firstApplyUrl && firstApplyUrl !== finalUrl) {
      const hop = await fetchPublicPageRespectful(firstApplyUrl);
      if (hop.isJsChallenge) {
        return {
          url: cleanUrl,
          finalUrl: hop.finalUrl || firstApplyUrl,
          title: hop.title || fetched.title,
          formScanStatus: 'js_challenge',
          notice:
            hop.reason ||
            'The linked application form uses a browser verification check. Use Scan in browser (Playwright) or open the form directly.',
          fields: [],
          applyLinks,
        };
      }
      const hopFields = (hop.formFields || []).map((f) => ({
        k: f.k,
        l: f.l,
        t: f.t,
        ...(f.required ? { required: true } : {}),
        ...(f.options && f.options.length > 0 ? { options: f.options } : {}),
      }));
      if (hopFields.length > 0) {
        return {
          url: cleanUrl,
          finalUrl: hop.finalUrl || firstApplyUrl,
          title: hop.title || fetched.title,
          formScanStatus: 'external_form',
          notice: `Followed the Apply link and found ${hopFields.length} real form field${hopFields.length === 1 ? '' : 's'}.`,
          fields: hopFields,
          applyLinks,
        };
      }
    }
  }

  return {
    url: cleanUrl,
    finalUrl,
    title: fetched.title,
    formScanStatus: 'needs_browser_scan',
    notice:
      fetched.reason ||
      'No static HTML form fields were found on this page — it may load its form dynamically with JavaScript or behind a sign-in step. Try Scan in browser (Playwright) or open the official link.',
    fields: [],
    applyLinks,
  };
}

export interface ExtractedUrlOpportunity {
  opportunity: ServerOpportunity;
  fetchMethod: 'direct_html' | 'url_context';
  robotsNote?: string;
}

export async function extractOpportunityFromUrl(
  rawUrl: string,
  profile: DiscoveryInput['profile'],
  notes?: string
): Promise<ExtractedUrlOpportunity> {
  const ai = getGeminiClient();
  const cleanUrl = sanitizeHttpUrl(rawUrl);
  if (!cleanUrl) {
    const err = new Error('Please provide a valid HTTP or HTTPS URL.') as Error & {
      statusCode?: number;
    };
    err.statusCode = 400;
    throw err;
  }

  const fetched = await fetchPublicPageRespectful(cleanUrl);
  let finalUrl = fetched.finalUrl || cleanUrl;
  const host = extractHostname(finalUrl);

  let realFields = (fetched.formFields || []).map((f) => ({
    k: f.k,
    l: f.l,
    t: f.t,
    ...(f.required ? { required: true } : {}),
    ...(f.options && f.options.length > 0 ? { options: f.options } : {}),
  }));
  const applyLinks = fetched.applyLinks || [];
  let formScanStatus: ServerOpportunity['formScanStatus'] = fetched.isJsChallenge
    ? 'js_challenge'
    : realFields.length > 0
      ? 'verified_html'
      : 'needs_browser_scan';
  let formNotice = fetched.isJsChallenge
    ? fetched.reason ||
      'This site uses a browser security checkpoint (JavaScript check) that blocks direct field reading. Use Scan in browser (Playwright) or open the link directly.'
    : '';

  if (!fetched.isJsChallenge && realFields.length === 0 && applyLinks.length > 0) {
    const firstApplyUrl = sanitizeHttpUrl(applyLinks[0]);
    if (firstApplyUrl && firstApplyUrl !== finalUrl) {
      const hop = await fetchPublicPageRespectful(firstApplyUrl);
      if (hop.isJsChallenge) {
        formScanStatus = 'js_challenge';
        formNotice =
          hop.reason ||
          'The linked application form uses a browser verification check. Use Scan in browser (Playwright) or open it directly.';
      } else if (hop.formFields && hop.formFields.length > 0) {
        realFields = hop.formFields.map((f) => ({
          k: f.k,
          l: f.l,
          t: f.t,
          ...(f.required ? { required: true } : {}),
          ...(f.options && f.options.length > 0 ? { options: f.options } : {}),
        }));
        formScanStatus = 'external_form';
        formNotice = `Found ${realFields.length} real field${realFields.length === 1 ? '' : 's'} on the linked application form.`;
      }
    }
  } else if (realFields.length > 0) {
    formNotice = `Found ${realFields.length} real form field${realFields.length === 1 ? '' : 's'} on this page.`;
  }

  let rawText = '';
  let fetchMethod: 'direct_html' | 'url_context' = 'direct_html';

  if (fetched.ok && fetched.text) {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: GEMINI_MODEL,
        input: `Extract structured opportunity details and concrete requirements from this page.\nURL: ${finalUrl}\nTitle: ${fetched.title || ''}\nNotes: ${notes || ''}\nStudent: ${profile.course || ''}, ${profile.country || ''}\n\nText:\n${fetched.text}\n\nReturn ONLY a JSON object with keys: title, provider, category, amount, deadline (YYYY-MM-DD or ''), url, tier (strong|good|stretch), match (0-100), fit (up to 3 strings), watch, minutes (number), req (array of {k,l,t} where t is 'text'|'textarea'|'file' — ONLY include requirements explicitly stated on the page, or [] if unclear).`,
        system_instruction:
          'Extract accurate details and requirements strictly from the text. Never invent generic form fields. Output valid JSON only.',
        store: false,
      }),
      15_000,
      'Page extraction'
    );
    rawText = extractTextAndCitations(interaction).text;
  } else {
    if (fetched.reason?.toLowerCase().includes('robots.txt')) {
      const err = new Error(
        'This site’s robots.txt restricts automated reading. You can still save the link manually or paste details into Notes.'
      ) as Error & { statusCode?: number; code?: string };
      err.statusCode = 403;
      err.code = 'ROBOTS_RESTRICTED';
      throw err;
    }

    fetchMethod = 'url_context';
    // If blocked by a JS security checkpoint, keep the response honest and do not invent fake fields
    if (fetched.isJsChallenge) {
      const hostName = host.replace(/^www\./, '');
      const slugTitle = finalUrl
        .split('/')
        .filter(Boolean)
        .slice(-1)[0]
        ?.replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
      return {
        opportunity: {
          id: 'opp_' + crypto.randomBytes(5).toString('hex'),
          title: (slugTitle ? `${slugTitle} Application` : `${hostName} Application`).slice(0, 140),
          provider: hostName.slice(0, 120),
          category: 'Opportunities',
          amount: 'See site',
          deadline: '',
          url: finalUrl,
          tier: 'good',
          match: 75,
          fit: [`Saved from ${hostName}`],
          watch:
            'Site uses a browser security checkpoint (e.g. Vercel/Cloudflare). Run Scan in browser or open directly to load exact fields.',
          minutes: 20,
          req: [],
          formScanStatus: 'js_challenge',
          formNotice,
          applyLinks: [],
          isOfficialSource: isOfficialSourceUrl(finalUrl, hostName),
          sourceVerified: false,
          discoveredAt: new Date().toISOString(),
          createdAt: Date.now(),
        },
        fetchMethod: 'direct_html',
        robotsNote: fetched.reason,
      };
    }

    const interaction = await withTimeout(
      ai.interactions.create({
        model: GEMINI_MODEL,
        input: `Inspect ${finalUrl} and extract structured opportunity details and concrete requirements. Notes: ${notes || 'None'}. Student country: ${profile.country || ''}, course: ${profile.course || ''}. Return ONLY a JSON object with keys: title, provider, category, amount, deadline (YYYY-MM-DD or ''), url, tier (strong|good|stretch), match (0-100), fit (up to 3 strings), watch, minutes (number), req (array of {k,l,t} where t is 'text'|'textarea'|'file' — ONLY include explicitly stated requirements, or [] if inaccessible).`,
        system_instruction:
          'Extract accurate opportunity details and requirements strictly from the URL. Never invent generic fields. Output valid JSON only.',
        tools: [{ type: 'url_context' }],
        store: false,
      }),
      18_000,
      'Link extraction'
    );
    rawText = extractTextAndCitations(interaction).text;
  }

  const parsed = safeParseJson<RawDiscoveredItem>(rawText);
  if (!parsed || (!parsed.title && !parsed.provider)) {
    const err = new Error(
      fetched.reason || 'Could not extract opportunity details from that link.'
    ) as Error & { statusCode?: number };
    err.statusCode = 422;
    throw err;
  }

  const resolvedUrl = sanitizeHttpUrl(parsed.url) || finalUrl;
  finalUrl = resolvedUrl;
  const provider = String(parsed.provider || host).trim();
  const match = Math.max(0, Math.min(100, Math.round(Number(parsed.match) || 80)));

  // Use real extracted HTML form fields whenever found; otherwise only keep explicit page reqs (no fake defaults)
  const resolvedReq =
    realFields.length > 0
      ? realFields
      : Array.isArray(parsed.req) && parsed.req.length > 0
        ? sanitizeRequirements(parsed.req)
        : [];

  if (!formNotice && resolvedReq.length === 0) {
    formNotice =
      'No form fields were exposed in static HTML. Use Scan in browser (Playwright) or open the portal to inspect the live form.';
  }

  return {
    opportunity: {
      id: 'opp_' + crypto.randomBytes(5).toString('hex'),
      title: String(parsed.title || fetched.title || `${host} Opportunity`).slice(0, 140),
      provider: provider.slice(0, 120),
      category: String(parsed.category || 'Opportunities').slice(0, 60),
      amount: String(parsed.amount || 'See site').slice(0, 80),
      deadline: normalizeDate(parsed.deadline),
      url: resolvedUrl,
      tier: clampTier(parsed.tier, match),
      match,
      fit: Array.isArray(parsed.fit)
        ? parsed.fit.map((s) => String(s).trim()).filter(Boolean).slice(0, 3)
        : [`Extracted from ${host}`],
      watch: String(parsed.watch || '').trim().slice(0, 220),
      minutes: Math.max(5, Math.min(90, Math.round(Number(parsed.minutes) || 20))),
      req: resolvedReq,
      formScanStatus,
      formNotice,
      applyLinks,
      isOfficialSource: isOfficialSourceUrl(resolvedUrl, provider),
      sourceVerified: true,
      discoveredAt: new Date().toISOString(),
      createdAt: Date.now(),
    },
    fetchMethod,
    robotsNote: fetched.reason,
  };
}

export interface PrepareApplicationInput {
  opportunity: {
    title: string;
    provider: string;
    category?: string;
    amount?: string;
    deadline?: string;
    url?: string;
    fit?: string[];
    req?: Array<{ k: string; l: string; t: string }>;
    ans?: Record<string, string>;
  };
  profile: Record<string, string | undefined>;
  extra: Array<{ l: string; v: string }>;
  essays: Array<{ title: string; body: string }>;
  referees: Array<{ name: string; role: string; email: string; relation: string }>;
  awards: Array<{ title: string; issuer: string; year: string; note: string }>;
  docs: Array<{ l: string; n: string }>;
}

export async function generateTailoredApplicationPack(
  input: PrepareApplicationInput
): Promise<{
  statement: string;
  answers: Array<{ q: string; a: string }>;
  checklist: string[];
}> {
  const ai = getGeminiClient();

  const prompt = `Draft a tailored, authentic application pack for this student.

Opportunity:
- Title: ${input.opportunity.title}
- Organization: ${input.opportunity.provider}
- Category: ${input.opportunity.category || 'Opportunity'}
- Value: ${input.opportunity.amount || 'See site'}
- Deadline: ${input.opportunity.deadline || 'Check official page'}
- Official URL: ${input.opportunity.url || ''}
- Fit notes: ${(input.opportunity.fit || []).join('; ')}
- Requirements: ${(input.opportunity.req || []).map((r) => r.l).join(', ')}
- Student answers: ${JSON.stringify(input.opportunity.ans || {})}

Student profile: ${JSON.stringify(input.profile)}
Additional details: ${input.extra.map((e) => `${e.l}: ${e.v}`).join('; ') || 'None'}
Saved essays: ${input.essays.map((e) => `[${e.title}] ${e.body}`).join('\n') || 'None'}
Awards: ${input.awards.map((a) => `${a.title} (${a.issuer} ${a.year}): ${a.note}`).join('; ') || 'None'}
Referees: ${input.referees.map((r) => `${r.name}, ${r.role} (${r.email})`).join('; ') || 'None'}
Documents on file: ${input.docs.map((d) => `${d.l}: ${d.n}`).join('; ') || 'None'}

Write a grounded 3-paragraph statement (200-280 words), 3-4 practical short-answer Q&As, and an attachment checklist. Do NOT fabricate facts.`;

  const interaction = await withTimeout(
    ai.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      system_instruction:
        'You are Vigil, a grounded scholarship, internship, SIWES, and career application writer. Use ONLY facts present in the student profile, saved essays, awards, referees, documents, and answers. Never invent achievements, GPAs, employers, dates, or credentials.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            statement: { type: 'string' },
            answers: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  q: { type: 'string' },
                  a: { type: 'string' },
                },
                required: ['q', 'a'],
              },
            },
            checklist: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['statement', 'answers', 'checklist'],
        },
      },
    }),
    20_000,
    'Application draft'
  );

  const parsed = safeParseJson<{
    statement?: string;
    answers?: Array<{ q: string; a: string }>;
    checklist?: string[];
  }>(interaction.output_text?.trim() || '');

  if (!parsed || !parsed.statement) {
    throw new Error('Could not generate a structured application draft. Please try again.');
  }

  return {
    statement: parsed.statement.trim(),
    answers: Array.isArray(parsed.answers)
      ? parsed.answers.filter((a) => a?.q && a?.a).slice(0, 6)
      : [],
    checklist: Array.isArray(parsed.checklist)
      ? parsed.checklist.map((s) => String(s).trim()).filter(Boolean).slice(0, 8)
      : [],
  };
}
