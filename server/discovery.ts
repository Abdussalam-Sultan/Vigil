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
import { HUMAN_VOICE_RULES } from './writer.ts';
import {
  extractHostname,
  isOfficialSourceUrl,
  selectSourceBatch,
} from './sources.ts';
import { discoverFromOpenWeb, type LiveWebCandidate } from './openWebDiscovery.ts';
import {
  evaluateCandidateRelevance,
  isRoleFocusedJobSearch,
  resolveTargetDomains,
  type FundingPref,
  type WorkModePref,
} from './relevance.ts';
import {
  readStore,
  writeStore,
  type DiscoveryRunLog,
  type FormFieldType,
  type ServerOpportunity,
  type TastePreferences,
} from './store.ts';

export interface DiscoveryInput {
  kinds: string[];
  domains?: string[];
  level: string;
  dest: string[];
  workMode?: WorkModePref;
  fundingPref?: FundingPref;
  q: string;
  excludeKeywords?: string;
  strictMatch?: boolean;
  officialOnly?: boolean;
  minMatch: number;
  taste?: TastePreferences;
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
    experience?: string;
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
  req?: Array<{ k?: string; l?: string; t?: string; required?: boolean; options?: string[] }>;
}

const VALID_FIELD_TYPES = new Set<FormFieldType>([
  'text',
  'url',
  'email',
  'tel',
  'number',
  'date',
  'textarea',
  'file',
  'select',
]);

const KNOWN_REQ_TYPES = new Map<string, FormFieldType>([
  ['name', 'text'],
  ['first_name', 'text'],
  ['last_name', 'text'],
  ['email', 'email'],
  ['referee_email', 'email'],
  ['phone', 'tel'],
  ['referee_phone', 'tel'],
  ['country', 'text'],
  ['city', 'text'],
  ['nationality', 'text'],
  ['school', 'text'],
  ['course', 'text'],
  ['gpa', 'text'],
  ['gradyear', 'number'],
  ['grad_year', 'number'],
  ['github', 'url'],
  ['linkedin', 'url'],
  ['portfolio', 'url'],
  ['website', 'url'],
  ['bio', 'textarea'],
  ['statement', 'textarea'],
  ['essay', 'textarea'],
  ['skills', 'textarea'],
  ['experience', 'textarea'],
  ['cv', 'file'],
  ['resume', 'file'],
  ['transcript', 'file'],
  ['id', 'file'],
  ['passport', 'file'],
  ['letter', 'file'],
  ['recommendation', 'file'],
]);

/**
 * Classifies a requirement field into the right HTML input type.
 * CRITICAL: Never infer `file` for links, URLs, handles, usernames, emails, phone numbers,
 * or identifier strings (e.g., "GitHub ID", "Student ID", "Matric ID", "ORCID", "National ID number",
 * "CV link", "Cover letter URL", "Reference letter email").
 */
export function inferRequirementFieldType(
  key: string,
  label: string,
  rawType?: string
): FormFieldType {
  const normalizedType = String(rawType || '').trim().toLowerCase() as FormFieldType;
  const keyLower = String(key || '').trim().toLowerCase();
  const labelLower = String(label || '').trim().toLowerCase();
  const hay = `${keyLower} ${labelLower}`;

  // Trust explicit HTML / schema file or select or textarea types first
  if (normalizedType === 'file') return 'file';
  if (normalizedType === 'select') return 'select';
  if (normalizedType === 'textarea') return 'textarea';

  // Signals that indicate a text/url/email/number input rather than a file upload
  const isLinkLike =
    /\b(url|link|website|webpage|homepage|portfolio|linkedin|github|gitlab|bitbucket|behance|dribbble|twitter|x\.com|orcid|handle|profile\s+link|social|repository|repo)\b/.test(
      hay
    ) && !/\b(upload|attach|file|pdf)\b/.test(labelLower);
  const isEmailLike = /\b(e-?mail|mail\s+address)\b/.test(hay);
  const isPhoneLike = /\b(phone|mobile|whatsapp|telephone|contact\s*number|tel)\b/.test(hay);
  const isIdOrCodeString =
    /\b(student|matric|matriculation|national|user|applicant|application|registration|reg|staff|employee|tax|passport|voter|nin|bvn|ssn|license|licence|github|gitlab|linkedin|orcid|zoom|skype|discord|telegram|slack|team|project|referral|tracking|member)\s*(id|no\.?|number|num|code|handle|username|slug)\b/.test(
      hay
    ) ||
    /\b(id\s*number|id\s*no\.?|id\s*code|id\s*handle|username|user\s*name|handle)\b/.test(
      hay
    );
  const isDateLike =
    /\b(date\s+of\s+birth|dob|birth\s*date|birthday|start\s*date|end\s*date|graduation\s*date|expected\s*date|available\s*from|completion\s*date)\b/.test(
      hay
    );
  const isNumberLike =
    /\b(graduation\s*year|grad\s*year|year\s*of\s*birth|year\s*of\s*study|age|household\s*size|family\s*income|annual\s*income|expected\s*salary|years\s*of\s*experience)\b/.test(
      hay
    );
  const isTextareaLike =
    /\b(essay|statement|motivation|proposal|experience|skills|description|summary|why\s+(do|are|should)|tell\s+us|about\s+yourself|career\s+goals|personal\s+background)\b/.test(
      hay
    ) && !isLinkLike;

  // Check explicit non-file types when model passed one
  if (normalizedType === 'url') return 'url';
  if (normalizedType === 'email') return 'email';
  if (normalizedType === 'tel') return 'tel';
  if (normalizedType === 'date') return 'date';
  if (normalizedType === 'number') return 'number';

  // Semantic checks — notice non-file signals ALWAYS beat file inference
  if (isEmailLike) return 'email';
  if (isPhoneLike) return 'tel';
  if (isDateLike) return 'date';
  if (isIdOrCodeString) return 'text';
  if (isLinkLike) {
    // e.g. "GitHub ID" already matched isIdOrCodeString above; "GitHub link/URL/profile" becomes url
    return 'url';
  }

  // Only infer `file` for unambiguous document upload phrases
  const isExplicitDocumentUpload =
    /\b(upload|attach|attachment|pdf|docx?)\b/.test(hay) ||
    /\b(cv|resume|résumé|curriculum\s*vitae)\b/.test(hay) ||
    /\b(academic\s*transcript|transcript|grade\s*sheet|statement\s*of\s*result)\b/.test(hay) ||
    /\b(cover\s*letter|motivation\s*letter|reference\s*letter|recommendation\s*letter|intro(duction)?\s*letter|admission\s*letter|siwes\s*letter)\b/.test(
      hay
    ) ||
    /\b(government\s*id|national\s*id\s*(card|scan|copy|photo|document)?|passport\s*(data\s*page|copy|scan|photo|bio\s*page)?|identity\s*document|proof\s*of\s*(identity|enrollment|citizenship|income|residence))\b/.test(
      hay
    ) ||
    /\b(certificate|diploma|headshot|passport\s*photo)\b/.test(hay);

  if (
    isExplicitDocumentUpload &&
    !/\b(email|e-?mail|phone|url|link|website|number|code|name|title|role|relation)\b/.test(
      labelLower
    )
  ) {
    return 'file';
  }

  if (isNumberLike) return 'number';
  if (isTextareaLike) return 'textarea';
  if (KNOWN_REQ_TYPES.has(keyLower)) {
    const known = KNOWN_REQ_TYPES.get(keyLower)!;
    // Never force `id` key to file unless the label actually implies an ID document upload
    if (keyLower === 'id' && /\b(github|student|matric|user|app|number|no|code|handle|username)\b/.test(labelLower)) {
      return 'text';
    }
    return known;
  }

  return 'text';
}

export function sanitizeRequirements(
  rawReq: RawDiscoveredItem['req'],
  fallbackWhenEmpty = false
): Array<{
  k: string;
  l: string;
  t: FormFieldType;
  required?: boolean;
  options?: string[];
}> {
  if (!Array.isArray(rawReq) || rawReq.length === 0) {
    if (!fallbackWhenEmpty) return [];
    return [
      { k: 'name', l: 'Full name', t: 'text' },
      { k: 'email', l: 'Email', t: 'email' },
      { k: 'cv', l: 'CV or résumé', t: 'file' },
      { k: 'transcript', l: 'Academic transcript', t: 'file' },
    ];
  }
  const seen = new Set<string>();
  const out: Array<{
    k: string;
    l: string;
    t: FormFieldType;
    required?: boolean;
    options?: string[];
  }> = [];

  for (const r of rawReq.slice(0, 12)) {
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

    const rawType = String(r?.t || '').trim().toLowerCase();
    const type = inferRequirementFieldType(key, label, rawType);

    const displayLabel =
      rawType &&
      !VALID_FIELD_TYPES.has(rawType as FormFieldType) &&
      rawType.length <= 60 &&
      !label.toLowerCase().includes(rawType)
        ? `${label}: ${String(r?.t).trim()}`
        : label;

    out.push({
      k: key,
      l: displayLabel.slice(0, 80),
      t: type,
      ...(typeof r?.required === 'boolean' ? { required: r.required } : {}),
      ...(Array.isArray(r.options)
        ? { options: r.options.map((option) => String(option).trim()).filter(Boolean).slice(0, 25) }
        : {}),
    });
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
  candidates: LiveWebCandidate[],
  resolvedDomainLabels: string[]
): string {
  const today = new Date().toISOString().slice(0, 10);
  const compactCandidates = candidates.map((c, idx) => ({
    id: idx + 1,
    title: c.title,
    provider: c.provider,
    category: c.categoryHint,
    location: c.locationHint || 'See site',
    amount: c.amount,
    deadline: c.deadlineHint,
    url: c.url,
    source: c.sourceName,
    relevanceScore: c.relevanceScore,
    relevanceReasons: c.relevanceReasons || [],
    summary: c.summary,
  }));

  return `Today is ${today}. Below are REAL, LIVE opportunities fetched just now from open-web feeds and official public APIs. They have already passed initial filtering — pick the 6 to 8 BEST, most genuinely relevant individual opportunities for this exact profile and extract clean structured entries.

Student / applicant profile:
- Level: ${input.level || 'Undergraduate'}
- Country: ${input.profile.country || 'Nigeria'}${input.profile.city ? ` (${input.profile.city})` : ''}
- Nationality: ${input.profile.nationality || input.profile.country || 'Not specified'}
- Languages: ${input.profile.languages || 'English'}
- School: ${input.profile.school || 'Not specified'}
- Course / field: ${input.profile.course || 'Not specified'}
- Target disciplines: ${resolvedDomainLabels.length > 0 ? resolvedDomainLabels.join(', ') : 'Inferred from profile'}
- Graduation year: ${input.profile.gradYear || 'Not specified'}
- GPA: ${input.profile.gpa || 'Not specified'}
- Test scores: ${input.profile.testScores || 'Not specified'}
- Skills: ${input.profile.skills || 'Not specified'}
- Experience: ${input.profile.experience || 'Not specified'}
- Interests: ${input.profile.interests || 'Not specified'}
- Work mode preference: ${input.workMode || 'any'}
- Funding / pay preference: ${input.fundingPref || input.profile.financialNeed || 'any'}
- Availability: ${input.profile.availability || 'Not specified'}
- Career goals: ${input.profile.careerGoals || input.profile.bio || 'Not specified'}
- Requested categories: ${categories.join(', ')}
- Preferred locations: ${input.dest.length > 0 ? input.dest.join(', ') : 'Anywhere'}
- Excluded keywords: ${input.excludeKeywords || 'None'}
- Learned taste — AVOID providers/categories/keywords: ${[
    ...(input.taste?.mutedProviders || []),
    ...(input.taste?.mutedCategories || []),
    ...(input.taste?.mutedKeywords || []),
  ].slice(0, 20).join(', ') || 'None'}
- Learned taste — PREFER categories/providers: ${[
    ...(input.taste?.likedCategories || []),
    ...(input.taste?.likedProviders || []),
  ].slice(0, 15).join(', ') || 'None'}
- Strict match mode: ${input.strictMatch !== false ? 'ON (reject any off-domain, senior, or wrong-level role)' : 'Relaxed'}
- Extra notes / focus: ${input.q || 'None'}

Live candidate list:
${JSON.stringify(compactCandidates, null, 2)}

Return ONLY a valid JSON array (no extra prose) where each item has:
{
  "title": "Exact program or role name copied from candidate",
  "provider": "Official organization or company name",
  "category": "Best matching category (Scholarships, Internships, SIWES placements, Fellowships, Grants, Competitions, Hackathons, Open-source stipends, Apprenticeships, Startup programs, Graduate programmes, Entry-level jobs, Research opportunities)",
  "amount": "Exact amount/prize/salary from candidate or 'See site'",
  "deadline": "YYYY-MM-DD ONLY if clearly present in candidate, otherwise ''",
  "url": "EXACT url copied verbatim from the chosen candidate above",
  "tier": "strong | good | stretch",
  "match": 60-96 integer fit score for this applicant,
  "fit": ["short reason grounded in profile & candidate 1", "short reason 2"],
  "watch": "Eligibility caveat or ''",
  "minutes": 15-35 integer prep estimate,
  "req": [
    { "k": "name|email|phone|school|course|gpa|github|linkedin|portfolio|bio|cv|transcript|passport_copy|skills|custom_key", "l": "Practical requirement", "t": "text|url|email|tel|number|date|textarea|file|select" }
  ]
}
STRICT RULES:
- ONLY select items from the candidate list above. Copy each item's exact "url" verbatim — NEVER invent, alter, or fabricate URLs, titles, deadlines, or funding amounts.
- REJECT any item whose discipline does NOT fit the applicant (e.g., never return law, legal, nursing, public health, journalism, retail banking, accounting, HR, or sales for a tech/engineering profile).
- REJECT any senior/director/principal/lead role or wrong degree level (e.g., PhD-only or Masters-only if applicant is Undergraduate).
- Skip generic roundup posts like "New Scholarships in X, Y, Z" if individual opportunities exist.
- Prefer diversity across providers/sources so results stay high-signal and varied.
- Use t="file" ONLY for actual file/document uploads (CV PDF, transcript, passport scan). NEVER use "file" for links, URLs, emails, handles, usernames, or ID numbers (use "url", "email", or "text").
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
  const selectedCategories =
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
          'Open-source stipends',
          'Apprenticeships',
          'Startup programs',
          'Graduate programmes',
          'Entry-level jobs',
          'Research opportunities',
        ];
  const categories =
    isRoleFocusedJobSearch(input.q) &&
    !selectedCategories.some((category) => /entry.level|graduate|job/i.test(category))
      ? [...selectedCategories, 'Entry-level jobs']
      : selectedCategories;

  const resolvedDomains = resolveTargetDomains(input.profile, input.domains, input.q);
  const strictMatch = input.strictMatch !== false;
  const relevanceCtx = {
    kinds: categories,
    domains: input.domains,
    level: input.level,
    dest: input.dest,
    workMode: input.workMode || 'any',
    fundingPref: input.fundingPref || 'any',
    q: input.q,
    excludeKeywords: input.excludeKeywords || '',
    strictMatch,
    officialOnly: Boolean(input.officialOnly),
    taste: input.taste,
    profile: input.profile,
  };

  const store = readStore();
  const runId = 'run_' + crypto.randomBytes(5).toString('hex');

  try {
    const ai = getGeminiClient();

    // Step 1: Discover fresh, real opportunities across live open-web feeds & official ATS boards
    const { candidates } = await discoverFromOpenWeb({
      kinds: categories,
      domains: input.domains,
      level: input.level,
      dest: input.dest,
      workMode: input.workMode || 'any',
      fundingPref: input.fundingPref || 'any',
      q: input.q,
      excludeKeywords: input.excludeKeywords || '',
      strictMatch,
      officialOnly: Boolean(input.officialOnly),
      taste: input.taste,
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
      // Step 2: Fast grounded Gemini ranking & requirement extraction strictly from verified live candidates
      const prompt = buildCandidateRankingPrompt(input, categories, candidates, resolvedDomains.labels);
      const interaction = await withRetry(
        () =>
          withTimeout(
            ai.interactions.create({
              model: GEMINI_MODEL,
              input: prompt,
              system_instruction:
                'You are Vigil, a strict, zero-hallucination opportunity curator. Select and enrich ONLY items from the provided live candidate list that genuinely match the applicant field, level, and filters. Copy each candidate URL verbatim. Always output ONLY a valid JSON array.',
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
        domains: resolvedDomains.labels,
        level: input.level,
        customSources: enabledCustom,
        runIndex: store.runs.filter((r) => r.status === 'ok').length,
        batchSize: 5,
      });
      const fallbackInteraction = await withTimeout(
        ai.interactions.create({
          model: GEMINI_MODEL,
          input: buildFallbackUrlContextPrompt(input, categories, sourceBatch),
          system_instruction:
            'Extract ONLY real opportunities verified from the provided URLs that match the applicant field and level. Never invent titles, URLs, deadlines, or amounts. Output ONLY a valid JSON array.',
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

      // Enforce exact match against verified live URLs or url_context citations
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

      const resolvedTitle = (liveMatch?.title || title).slice(0, 140);
      const resolvedCategory = String(
        raw.category || liveMatch?.categoryHint || categories[0] || 'Opportunities'
      ).slice(0, 60);
      const resolvedAmount = String(raw.amount || liveMatch?.amount || 'See site').slice(0, 80);

      // Post-ranking deterministic hard gate: Gemini cannot bypass field, level, seniority, or exclude filters
      const verdict = evaluateCandidateRelevance(
        {
          title: resolvedTitle,
          provider,
          url: resolvedUrl,
          summary: liveMatch?.summary || (Array.isArray(raw.fit) ? raw.fit.join(' ') : ''),
          amount: resolvedAmount,
          categoryHint: resolvedCategory,
          locationHint: liveMatch?.locationHint || '',
          isAggregator: liveMatch ? liveMatch.isAggregator : !isOfficialSourceUrl(resolvedUrl, provider),
          tags: liveMatch?.tags,
          jobLevel: liveMatch?.jobLevel,
        },
        relevanceCtx
      );
      if (!verdict.allowed) continue;

      seenMappedUrls.add(resolvedUrl.toLowerCase());

      // Conservative score blend so off-domain items are never inflated past deterministic scoring
      const rawGeminiScore = Math.max(0, Math.min(100, Math.round(Number(raw.match) || verdict.score)));
      const match = Math.max(
        0,
        Math.min(96, Math.round(Math.min(rawGeminiScore, verdict.score + 10) * 0.45 + verdict.score * 0.55))
      );
      const req = sanitizeRequirements(raw.req);

      mapped.push({
        id: 'opp_' + crypto.randomBytes(5).toString('hex'),
        title: resolvedTitle,
        provider: provider.slice(0, 120),
        category: resolvedCategory,
        amount: resolvedAmount,
        deadline: normalizeDate(raw.deadline || liveMatch?.deadlineHint),
        url: resolvedUrl,
        tier: clampTier(undefined, match),
        match,
        fit:
          Array.isArray(raw.fit) && raw.fit.length > 0
            ? raw.fit.map((s) => String(s).trim()).filter(Boolean).slice(0, 3)
            : verdict.reasons.length > 0
              ? verdict.reasons.slice(0, 3)
              : ['Matched your profile and active filters'],
        watch: String(raw.watch || verdict.watch || '').trim().slice(0, 220),
        minutes: Math.max(5, Math.min(90, Math.round(Number(raw.minutes) || 20))),
        req,
        isOfficialSource: isOfficialSourceUrl(resolvedUrl, provider) || Boolean(liveMatch && !liveMatch.isAggregator),
        sourceVerified: true,
        discoveredAt: new Date(now).toISOString(),
        createdAt: now - mapped.length * 1000,
      });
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

    // Strict threshold enforcement — never fall back to low-relevance or off-category matches
    const minMatchThreshold = Math.max(0, Math.min(95, Number(input.minMatch) || 0));
    const candidatePool = mapped
      .filter((item) => (minMatchThreshold > 0 ? item.match >= minMatchThreshold : true))
      .sort((a, b) => b.match - a.match);

    const { unique, duplicatesRemoved } = deduplicateOpportunities(
      candidatePool,
      clientBaseline
    );
    const {
      unique: newForStore,
      duplicatesRemoved: storedDuplicatesRemoved,
    } = deduplicateOpportunities(unique, store.discovered);
    const officialCount = newForStore.filter((i) => i.isOfficialSource).length;

    const runLog: DiscoveryRunLog = {
      id: runId,
      startedAt,
      finishedAt: new Date().toISOString(),
      trigger: input.trigger || 'manual',
      status: 'ok',
      foundCount: mapped.length,
      newCount: newForStore.length,
      duplicatesRemoved: duplicatesRemoved + storedDuplicatesRemoved,
      officialCount,
      categoriesSearched: categories,
    };

    store.discovered = [...newForStore, ...store.discovered].slice(0, 250);
    store.runs = [runLog, ...store.runs].slice(0, 30);
    store.config.lastRunAt = runLog.finishedAt;
    writeStore(store);

    return { items: newForStore, run: runLog };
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
  formScanComplete: boolean;
  notice: string;
  fields: Array<{
    k: string;
    l: string;
    t: FormFieldType;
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
      formScanComplete: false,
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
    required: Boolean(f.required),
    ...(f.options && f.options.length > 0 ? { options: f.options } : {}),
  }));

  const isLikelyApplicationForm = (
    fields: Array<{ k: string; l: string; t: FormFieldType }>
  ): boolean => {
    if (fields.length >= 3) return true;
    return fields.some(
      (f) =>
        ['email', 'file', 'textarea', 'tel'].includes(f.t) ||
        /\b(full[\s_-]?name|first[\s_-]?name|last[\s_-]?name|applicant|e-?mail|phone|cv|resume|transcript|essay|statement)\b/i.test(
          `${f.k} ${f.l}`
        )
    );
  };

  if (directFields.length > 0 && isLikelyApplicationForm(directFields)) {
    return {
      url: cleanUrl,
      finalUrl,
      title: fetched.title,
      formScanStatus: 'verified_html',
      formScanComplete: false,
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
          formScanComplete: false,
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
        required: Boolean(f.required),
        ...(f.options && f.options.length > 0 ? { options: f.options } : {}),
      }));
      if (hopFields.length > 0 && isLikelyApplicationForm(hopFields)) {
        return {
          url: cleanUrl,
          finalUrl: hop.finalUrl || firstApplyUrl,
          title: hop.title || fetched.title,
          formScanStatus: 'external_form',
          formScanComplete: false,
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
    formScanComplete: false,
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
        input: `Extract structured opportunity details and concrete requirements from this page.\nURL: ${finalUrl}\nTitle: ${fetched.title || ''}\nNotes: ${notes || ''}\nStudent: ${profile.course || ''}, ${profile.country || ''}\n\nText:\n${fetched.text}\n\nReturn ONLY a JSON object with keys: title, provider, category, amount, deadline (YYYY-MM-DD or ''), url, tier (strong|good|stretch), match (0-100), fit (up to 3 strings), watch, minutes (number), req (array of {k,l,t} where t is 'text'|'url'|'email'|'tel'|'number'|'date'|'textarea'|'file'|'select' — use 'file' ONLY for actual document uploads, NEVER for links/URLs/ID numbers/handles; ONLY include requirements explicitly stated on the page, or [] if unclear).`,
        system_instruction:
          'Extract accurate details and requirements strictly from the text. Never invent generic form fields. Output valid JSON only.',
        store: false,
      }),
      35_000,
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
        input: `Inspect ${finalUrl} and extract structured opportunity details and concrete requirements. Notes: ${notes || 'None'}. Student country: ${profile.country || ''}, course: ${profile.course || ''}. Return ONLY a JSON object with keys: title, provider, category, amount, deadline (YYYY-MM-DD or ''), url, tier (strong|good|stretch), match (0-100), fit (up to 3 strings), watch, minutes (number), req (array of {k,l,t} where t is 'text'|'url'|'email'|'tel'|'number'|'date'|'textarea'|'file'|'select' — use 'file' ONLY for actual document uploads, NEVER for links/URLs/ID numbers/handles; ONLY include explicitly stated requirements, or [] if inaccessible).`,
        system_instruction:
          'Extract accurate opportunity details and requirements strictly from the URL. Never invent generic fields. Output valid JSON only.',
        tools: [{ type: 'url_context' }],
        store: false,
      }),
      40_000,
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
    req?: Array<{ k: string; l: string; t: string; options?: string[]; required?: boolean }>;
    ans?: Record<string, string>;
  };
  profile: Record<string, string | undefined>;
  extra: Array<{ l: string; v: string }>;
  essays: Array<{ title: string; body: string; isSample?: boolean }>;
  referees: Array<{ name: string; role: string; email: string; relation: string }>;
  awards: Array<{ title: string; issuer: string; year: string; note: string }>;
  docs: Array<{ l: string; n: string }>;
  tone?: 'natural' | 'warm' | 'concise' | 'confident' | 'academic';
  styleNote?: string;
}

export async function generateTailoredApplicationPack(
  input: PrepareApplicationInput
): Promise<{
  statement: string;
  answers: Array<{ q: string; a: string }>;
  fieldAnswers: Record<string, string>;
  checklist: string[];
}> {
  const ai = getGeminiClient();
  const nonFileFields = (input.opportunity.req || []).filter((r) => r.t !== 'file');
  const fileFields = (input.opportunity.req || []).filter((r) => r.t === 'file');

  const fieldSpecText =
    nonFileFields.length > 0
      ? nonFileFields
          .map((r) => {
            const opts =
              Array.isArray(r.options) && r.options.length > 0
                ? ` | options: ${r.options.slice(0, 12).join(' / ')}`
                : '';
            const reqMark = r.required ? ' | required' : '';
            return `- key="${r.k}" | label="${r.l}" | type="${r.t}"${reqMark}${opts}`;
          })
          .join('\n')
      : 'No non-file form fields have been scanned yet.';

  const hasLongFormField = nonFileFields.some(
    (r) =>
      r.t === 'textarea' ||
      /\b(statement|motivation|essay|cover|why|bio|about|goal|plan|experience|project|describe|explain|tell us)\b/i.test(
        `${r.k} ${r.l}`
      )
  );

  const prompt = `Fill ONLY the actual application form fields listed below for this student, using ONLY facts from their saved profile, essays, awards, referees, documents, and existing answers. Do NOT invent generic questions or fabricate facts.

Opportunity:
- Title: ${input.opportunity.title}
- Organization: ${input.opportunity.provider}
- Category: ${input.opportunity.category || 'Opportunity'}
- Value: ${input.opportunity.amount || 'See site'}
- Deadline: ${input.opportunity.deadline || 'Check official page'}
- Official URL: ${input.opportunity.url || ''}
- Fit notes: ${(input.opportunity.fit || []).join('; ')}

Actual form fields to answer (non-file):
${fieldSpecText}

File upload fields detected on the form:
${fileFields.map((r) => `- ${r.l}`).join('\n') || 'None'}

Existing student answers for specific keys: ${JSON.stringify(input.opportunity.ans || {})}
Student profile: ${JSON.stringify(input.profile)}
Additional details: ${input.extra.map((e) => `${e.l}: ${e.v}`).join('; ') || 'None'}
Saved essays: ${
    [
      ...input.essays.filter((e) => e.isSample),
      ...input.essays.filter((e) => !e.isSample),
    ]
      .map((e) => `[${e.isSample ? 'Voice sample · ' : ''}${e.title}] ${e.body}`)
      .join('\n') || 'None'
  }
Awards: ${input.awards.map((a) => `${a.title} (${a.issuer} ${a.year}): ${a.note}`).join('; ') || 'None'}
Referees: ${input.referees.map((r) => `${r.name}, ${r.role} (${r.email})`).join('; ') || 'None'}
Documents on file: ${input.docs.map((d) => `${d.l}: ${d.n}`).join('; ') || 'None'}

Instructions:
1. Return "fieldEntries" with ONE entry for each actual non-file form field key above that you can accurately fill or tailor using ONLY verified student facts.
2. Preserve any existing student answer verbatim unless empty.
3. For "select" fields with options, pick the exact closest matching option string.
4. For short fields (name, email, phone, URL, GPA, school, course, year, etc.), return ONLY the exact clean value with no extra commentary.
5. For textarea / essay / motivation / "why us" fields, write a grounded, authentic response tailored to this opportunity (concise and natural, 100-250 words unless the label asks for shorter).
6. Leave a field OUT of "fieldEntries" if the required personal fact is missing from the student's profile (do NOT guess or write placeholders like "[Insert X]").
7. Only populate "statement" if ${hasLongFormField ? 'a statement/essay field exists (copy the main essay there)' : 'no fields were scanned yet (in which case keep it empty "")'}.
8. Populate "checklist" with the real file upload fields needed (or matching saved filenames).`;

  const toneDirective = input.tone
    ? `Preferred tone: ${input.tone}.${input.styleNote?.trim() ? ` Personal style note: ${input.styleNote.trim().slice(0, 300)}` : ''}`
    : input.styleNote?.trim()
      ? `Personal style note: ${input.styleNote.trim().slice(0, 300)}`
      : '';

  const interaction = await withTimeout(
    ai.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      system_instruction: `You are Vigil, a sharp, grounded scholarship, internship, SIWES, and career application writer. Return values ONLY for the exact form field keys provided. Use ONLY facts present in the student profile, saved essays, awards, referees, documents, and answers. Never invent achievements, GPAs, employers, dates, or generic Q&A questions.${toneDirective ? `\n${toneDirective}` : ''}\n\n${HUMAN_VOICE_RULES}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            fieldEntries: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  key: { type: 'string' },
                  value: { type: 'string' },
                },
                required: ['key', 'value'],
              },
            },
            statement: { type: 'string' },
            checklist: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['fieldEntries', 'checklist'],
        },
      },
    }),
    60_000,
    'Application draft'
  );

  const parsed = safeParseJson<{
    fieldEntries?: Array<{ key?: string; value?: string }>;
    statement?: string;
    checklist?: string[];
  }>(interaction.output_text?.trim() || '');

  if (!parsed) {
    throw new Error('Could not generate a structured application draft. Please try again.');
  }

  const allowedKeys = new Map(nonFileFields.map((r) => [r.k, r]));
  const fieldAnswers: Record<string, string> = {};
  for (const entry of Array.isArray(parsed.fieldEntries) ? parsed.fieldEntries : []) {
    const key = typeof entry?.key === 'string' ? entry.key.trim() : '';
    const value = typeof entry?.value === 'string' ? entry.value.trim() : '';
    if (!key || !value) continue;
    if (allowedKeys.size > 0 && !allowedKeys.has(key)) continue;
    fieldAnswers[key] = value;
  }

  // Keep backwards-compatible answers array mapped strictly to actual form field labels
  const answers = nonFileFields
    .map((r) => {
      const val = fieldAnswers[r.k];
      return val ? { q: r.l, a: val } : null;
    })
    .filter((entry): entry is { q: string; a: string } => entry !== null);

  const checklist = Array.isArray(parsed.checklist)
    ? parsed.checklist.map((s) => String(s).trim()).filter(Boolean).slice(0, 10)
    : fileFields.map((f) => f.l);

  const fallbackStatement =
    typeof parsed.statement === 'string' && parsed.statement.trim() && hasLongFormField
      ? parsed.statement.trim()
      : '';

  return {
    statement: fallbackStatement,
    answers,
    fieldAnswers,
    checklist,
  };
}
