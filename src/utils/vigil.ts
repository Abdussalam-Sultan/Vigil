import {
  DEFAULT_SOURCES,
  INITIAL_STATE,
  LEGACY_STORAGE_KEY,
  PROFILE_FIELDS,
  STORAGE_KEY,
} from '../constants/vigil';
import type {
  DocumentRecord,
  Opportunity,
  ThemeMode,
  VigilState,
} from '../types/vigil';

export function todayKey(): string {
  const d = new Date();
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 9);
}

export function daysUntil(deadline?: string): number | null {
  if (!deadline) return null;
  const t = Date.parse(deadline);
  if (Number.isNaN(t)) return null;
  return Math.ceil((t - Date.now()) / 864e5);
}

export function futureDateISO(daysFromNow: number): string {
  const d = new Date(Date.now() + daysFromNow * 864e5);
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
}

export interface ResolvedFieldResult {
  value: string;
  source: 'override' | 'profile' | 'extra' | 'referee' | 'awards' | 'file' | 'essay' | 'missing';
}

function splitFullName(name?: string): { first: string; last: string } {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: '', last: '' };
  if (parts.length === 1) return { first: parts[0], last: '' };
  return { first: parts[0], last: parts.slice(1).join(' ') };
}

export function resolveFieldValue(
  state: VigilState,
  item: Opportunity,
  key: string,
  fieldType?: string,
  label = ''
): ResolvedFieldResult {
  const hay = `${key} ${label}`.toLowerCase().replace(/[_-]+/g, ' ');

  // 1. File uploads match saved docs (honoring explicit per-application doc choices)
  if (fieldType === 'file') {
    const chosenId = item.docChoices?.[key];
    if (chosenId) {
      const chosen = state.docs.find((d) => d.id === chosenId);
      if (chosen) return { value: chosen.n, source: 'file' };
    }
    const matching = getMatchingDocs(state, key, label);
    if (matching.length > 0) return { value: matching[0].n, source: 'file' };
    return { value: '', source: 'missing' };
  }

  // 2. Explicit per-application override or drafted response
  const answerVal = item.ans?.[key]?.trim();
  if (answerVal) {
    return { value: answerVal, source: 'override' };
  }

  // 3. Direct profile key match
  const directProfile = state.p[key]?.trim();
  if (directProfile) {
    return { value: directProfile, source: 'profile' };
  }

  // 4. Direct custom extra detail match
  const directExtra = state.extra.find((x) => x.k === key && x.v?.trim());
  if (directExtra) {
    return { value: directExtra.v.trim(), source: 'extra' };
  }

  // 5. Referee fields
  const firstRef = state.referees[0];
  if (
    firstRef &&
    /\b(referee|reference|recommender|advisor|supervisor)\b/.test(hay)
  ) {
    if (/e ?mail/.test(hay) && firstRef.email?.trim()) {
      return { value: firstRef.email.trim(), source: 'referee' };
    }
    if (/\b(role|title|position|designation|occupation)\b/.test(hay) && firstRef.role?.trim()) {
      return { value: firstRef.role.trim(), source: 'referee' };
    }
    if (/\brelation/.test(hay) && firstRef.relation?.trim()) {
      return { value: firstRef.relation.trim(), source: 'referee' };
    }
    if (/\bname\b/.test(hay) && firstRef.name?.trim()) {
      return { value: firstRef.name.trim(), source: 'referee' };
    }
  }

  // 6. Synonym matching against standard profile fields (prevents asking for info already saved!)
  const { first, last } = splitFullName(state.p.name);
  const p = state.p;
  const pick = (v: string | undefined, source: ResolvedFieldResult['source'] = 'profile') =>
    v && v.trim() ? { value: v.trim(), source } : null;

  const isThirdParty = /\b(referee|reference|recommender|advisor|supervisor|parent|guardian|emergency|next of kin)\b/.test(hay);
  if (!isThirdParty) {
    const matched =
      (/\blinkedin\b/.test(hay) && pick(p.linkedin)) ||
      (/\bgithub\b/.test(hay) && pick(p.github)) ||
      (/\b(portfolio|website|homepage|personal url|personal site)\b/.test(hay) && pick(p.portfolio)) ||
      (/\be ?mail\b/.test(hay) && pick(p.email)) ||
      (/\b(phone|mobile|whatsapp|telephone|tel|contact number)\b/.test(hay) && pick(p.phone)) ||
      (/\b(first name|given name|forename)\b/.test(hay) && pick(first)) ||
      (/\b(last name|surname|family name)\b/.test(hay) && pick(last)) ||
      (/\b(full name|applicant name|candidate name|your name|name)\b/.test(hay) &&
        !/\b(school|university|college|institution|company|organization|organisation|project|file|program|scholarship|course)\b/.test(hay) &&
        pick(p.name)) ||
      (/\b(nationality|citizenship)\b/.test(hay) && pick(p.nationality)) ||
      (/\b(city|town|state|current location|region)\b/.test(hay) && pick(p.city)) ||
      (/\b(country|residence)\b/.test(hay) && pick(p.country)) ||
      (/\b(university|institution|college|school|alma mater)\b/.test(hay) && pick(p.school)) ||
      (/\b(course|major|degree|program|programme|field of study|discipline|department)\b/.test(hay) &&
        !/\b(scholarship|program name)\b/.test(hay) &&
        pick(p.course)) ||
      (/\b(gpa|cgpa|grade|classification|class of degree)\b/.test(hay) && pick(p.gpa)) ||
      (/\b(grad year|graduation year|expected graduation|year of graduation|completion year)\b/.test(hay) && pick(p.gradYear)) ||
      (/\b(test score|ielts|toefl|gre|sat)\b/.test(hay) && pick(p.testScores)) ||
      (/\blanguage/.test(hay) && pick(p.languages)) ||
      (/\bskill/.test(hay) && pick(p.skills)) ||
      (/\binterest/.test(hay) && pick(p.interests)) ||
      (/\b(career goal|future plan|long term goal)\b/.test(hay) && pick(p.careerGoals)) ||
      (/\b(experience|project|leadership|extracurricular|work history)\b/.test(hay) && pick(p.experience)) ||
      (/\b(financial need|scholarship need)\b/.test(hay) && pick(p.financialNeed)) ||
      (/\b(availability|start date|available from)\b/.test(hay) && pick(p.availability)) ||
      (/\b(bio|about you|short bio|background)\b/.test(hay) &&
        (pick(p.bio) || (state.essays[0]?.body ? pick(state.essays[0].body, 'essay') : null))) ||
      (/\b(awards?|honou?rs?|achievements?|distinctions?|prizes?)\b/.test(hay) &&
        state.awards.length > 0 &&
        pick(
          state.awards
            .map((a) => [a.title, a.issuer, a.year].filter(Boolean).join(' — '))
            .filter(Boolean)
            .join('; '),
          'awards'
        ));
    if (matched) return matched;
  }

  // 7. Match saved custom details by label overlap
  const normalizedLabel = label.trim().toLowerCase();
  if (normalizedLabel) {
    const byExtraLabel = state.extra.find((x) => {
      const xl = (x.l || '').trim().toLowerCase();
      return xl && x.v?.trim() && (xl === normalizedLabel || (xl.length >= 4 && normalizedLabel.includes(xl)));
    });
    if (byExtraLabel) return { value: byExtraLabel.v.trim(), source: 'extra' };
  }

  // 8. Legacy untyped doc match
  if (!fieldType) {
    const docMatch = state.docs.find((d) => d.k === key);
    if (docMatch) return { value: docMatch.n, source: 'file' };
  }

  return { value: '', source: 'missing' };
}

export function hasRequirement(
  state: VigilState,
  item: Opportunity,
  key: string,
  fieldType?: string,
  label = ''
): boolean {
  return Boolean(resolveFieldValue(state, item, key, fieldType, label).value);
}

export function missingRequirements(state: VigilState, item: Opportunity) {
  return (item.req || []).filter(
    (r) => r.required !== false && !hasRequirement(state, item, r.k, r.t, r.l)
  );
}

export function countDoneToday(state: VigilState): number {
  const today = todayKey();
  return state.items.filter((i) => i.dd === today).length;
}

export function profileCompletion(state: VigilState): number {
  const checks = [
    state.p.name,
    state.p.email,
    state.p.phone,
    state.p.country,
    state.p.school,
    state.p.course,
    state.p.gpa,
    state.p.gradYear,
    state.p.skills || state.p.interests,
    state.p.linkedin || state.p.github || state.p.portfolio,
    state.p.bio || state.p.careerGoals,
    state.docs.some((d) => d.k === 'cv'),
    state.docs.some((d) => d.k === 'transcript'),
    state.essays.length > 0,
    state.referees.length > 0,
    state.awards.length > 0,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

export function missingProfileHighlights(state: VigilState): string[] {
  const gaps: string[] = [];
  if (!state.p.country) gaps.push('Country');
  if (!state.p.school || !state.p.course) gaps.push('School & course');
  if (!state.p.gpa) gaps.push('GPA / grade');
  if (!state.p.skills) gaps.push('Skills');
  if (!state.p.linkedin && !state.p.github && !state.p.portfolio) gaps.push('Links');
  if (!state.p.bio && !state.p.careerGoals) gaps.push('Goals / bio');
  if (!state.docs.some((d) => d.k === 'cv')) gaps.push('CV');
  if (state.referees.length === 0) gaps.push('Referee');
  return gaps;
}

export function initialsFromName(name?: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'V';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function detectDocumentKey(label: string, fallback: string): string {
  const lower = label.toLowerCase();
  if (/\bcv\b|resume|résumé/.test(lower)) return 'cv';
  if (/transcript/.test(lower)) return 'transcript';
  if (/passport|\bid\b/.test(lower)) return 'id';
  return fallback;
}

export function isValidEmail(value?: string): boolean {
  return Boolean(value && /\S+@\S+\.\S+/.test(value));
}

export function normalizeHttpsUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function titleFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname
      .split('/')
      .filter((s) => s && !/^(en|apply|scholarships?|programs?|index\.html?)$/i.test(s));
    const last = segments[segments.length - 1];
    if (last) {
      return last
        .replace(/[-_]+/g, ' ')
        .replace(/\.[a-z0-9]+$/i, '')
        .replace(/\b\w/g, (c) => c.toUpperCase());
    }
    const host = parsed.hostname.replace(/^www\./, '').split('.')[0];
    return `${host.charAt(0).toUpperCase() + host.slice(1)} Opportunity`;
  } catch {
    return 'New Opportunity';
  }
}

export function applyTheme(theme: ThemeMode): void {
  if (theme === 'auto') {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = theme;
  }
}

export function loadState(): VigilState {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return { ...INITIAL_STATE };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const merged: VigilState = {
      ...INITIAL_STATE,
    };

    if (parsed.profile && !parsed.p) {
      merged.p = (parsed.profile as VigilState['p']) || {};
    }
    if (parsed.p) {
      Object.assign(merged, parsed);
    }
    const savedKinds = Array.isArray(parsed.kinds)
      ? parsed.kinds.filter((kind): kind is string => typeof kind === 'string')
      : null;
    const legacyDefaultKinds = ['Scholarships', 'Internships', 'Hackathons'];
    merged.kinds =
      !savedKinds ||
      (savedKinds.length === legacyDefaultKinds.length &&
        legacyDefaultKinds.every((kind) => savedKinds.includes(kind)))
        ? [...INITIAL_STATE.kinds]
        : savedKinds;

    if (parsed.files && !parsed.docs && typeof parsed.files === 'object') {
      const legacyLabels: Record<string, string> = {
        cv: 'CV or résumé',
        transcript: 'Transcript',
        id: 'ID or passport',
      };
      merged.docs = Object.entries(parsed.files as Record<string, string>).map(
        ([k, n]): DocumentRecord => ({
          id: k,
          k,
          l: legacyLabels[k] || k,
          n,
        })
      );
    }

    merged.essays = Array.isArray(merged.essays) ? merged.essays : [];
    merged.referees = Array.isArray(merged.referees) ? merged.referees : [];
    merged.awards = Array.isArray(merged.awards) ? merged.awards : [];
    merged.variants = Array.isArray(merged.variants) ? merged.variants : [];
    merged.autoSearch = merged.autoSearch !== false;
    merged.sources =
      Array.isArray(merged.sources) && merged.sources.length > 0
        ? merged.sources
        : DEFAULT_SOURCES;
    merged.cadence = merged.cadence || 'every_6h';
    merged.minMatch = typeof merged.minMatch === 'number' ? merged.minMatch : 70;
    merged.domains = Array.isArray(merged.domains) ? merged.domains : [];
    merged.workMode =
      merged.workMode === 'remote' ||
      merged.workMode === 'hybrid' ||
      merged.workMode === 'onsite'
        ? merged.workMode
        : 'any';
    merged.fundingPref =
      merged.fundingPref === 'paid' ||
      merged.fundingPref === 'fully_funded' ||
      merged.fundingPref === 'stipend'
        ? merged.fundingPref
        : 'any';
    merged.excludeKeywords =
      typeof merged.excludeKeywords === 'string' ? merged.excludeKeywords : '';
    merged.strictMatch = merged.strictMatch !== false;
    merged.officialOnly = Boolean(merged.officialOnly);
    merged.autoApplyMaxPerRun =
      typeof merged.autoApplyMaxPerRun === 'number' && Number.isFinite(merged.autoApplyMaxPerRun)
        ? Math.max(1, Math.min(5, Math.round(merged.autoApplyMaxPerRun)))
        : 3;
    merged.writingTone =
      merged.writingTone === 'warm' ||
      merged.writingTone === 'concise' ||
      merged.writingTone === 'confident' ||
      merged.writingTone === 'academic'
        ? merged.writingTone
        : 'natural';
    merged.writingStyleNote =
      typeof merged.writingStyleNote === 'string'
        ? merged.writingStyleNote.slice(0, 300)
        : '';
    merged.taste = normalizeTaste(merged.taste);

    merged.items = (merged.items || []).map((item) =>
      item.st === 'busy' ? { ...item, st: 'need' } : item
    );

    return merged;
  } catch {
    return { ...INITIAL_STATE };
  }
}

export function normalizeTaste(
  raw: VigilState['taste'] | undefined
): NonNullable<VigilState['taste']> {
  const cleanList = (arr: unknown, max: number) =>
    Array.isArray(arr)
      ? Array.from(
          new Set(
            arr
              .map((s) => String(s || '').trim().slice(0, 80))
              .filter(Boolean)
          )
        ).slice(0, max)
      : [];

  return {
    mutedProviders: cleanList(raw?.mutedProviders, 40),
    mutedCategories: cleanList(raw?.mutedCategories, 20),
    mutedKeywords: cleanList(raw?.mutedKeywords, 40),
    likedCategories: cleanList(raw?.likedCategories, 20),
    likedProviders: cleanList(raw?.likedProviders, 40),
    recentFeedback: Array.isArray(raw?.recentFeedback)
      ? raw.recentFeedback
          .filter(
            (e) =>
              e &&
              typeof e === 'object' &&
              typeof e.title === 'string' &&
              (e.action === 'skip' || e.action === 'mute' || e.action === 'like')
          )
          .slice(0, 40)
      : [],
  };
}

const MUTE_STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'into',
  'your',
  'that',
  'this',
  'program',
  'programme',
  'opportunity',
  'open',
  'apply',
  'now',
  'remote',
  'online',
  'global',
  'international',
  'students',
  'student',
  'undergraduate',
  'fellowship',
  'scholarship',
  'internship',
  'intern',
  'grant',
  'award',
  'annual',
  'summer',
  'spring',
  'fall',
  'winter',
  'cohort',
  'application',
]);

export function extractQuickMuteKeywords(title: string, provider?: string): string[] {
  const provLower = (provider || '').toLowerCase();
  const tokens = title
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(
      (tok) =>
        tok.length >= 4 &&
        !/^\d+$/.test(tok) &&
        !MUTE_STOP_WORDS.has(tok) &&
        !(provLower && provLower.includes(tok))
    );
  return Array.from(new Set(tokens)).slice(0, 3);
}

export function itemMatchesTasteMute(
  item: { title: string; provider?: string; category?: string },
  taste?: VigilState['taste']
): boolean {
  if (!taste) return false;
  const prov = (item.provider || '').trim().toLowerCase();
  const cat = (item.category || '').trim().toLowerCase();
  const hay = `${item.title} ${prov} ${cat}`.toLowerCase();

  if (prov && taste.mutedProviders.some((p) => prov === p.toLowerCase() || prov.includes(p.toLowerCase()))) {
    return true;
  }
  if (cat && taste.mutedCategories.some((c) => cat === c.toLowerCase())) {
    return true;
  }
  if (taste.mutedKeywords.some((kw) => kw.length >= 2 && hay.includes(kw.toLowerCase()))) {
    return true;
  }
  return false;
}

export function saveState(state: VigilState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in preview mode
  }
}

export function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text: string): boolean {
  const el = document.createElement('textarea');
  el.value = text;
  el.setAttribute('readonly', '');
  el.style.position = 'fixed';
  el.style.opacity = '0';
  document.body.appendChild(el);
  el.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  el.remove();
  return ok;
}

export function isSafeHttpsUrl(url?: string): boolean {
  return Boolean(url && /^https?:\/\//.test(url));
}

export function greetingForHour(name?: string): string {
  const h = new Date().getHours();
  const base = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const first = name?.trim().split(/\s+/)[0];
  return first ? `${base}, ${first}` : base;
}

export interface FieldChoice {
  id: string;
  label: string;
  value: string;
  isPrimary?: boolean;
}

export function getFieldChoices(state: VigilState, key: string): FieldChoice[] {
  const choices: FieldChoice[] = [];
  const primary = (state.p[key] || '').trim();
  if (primary) {
    choices.push({ id: `primary:${key}`, label: 'Primary', value: primary, isPrimary: true });
  }
  const variants = (state.variants || []).filter(
    (v) => v.key === key && v.value?.trim()
  );
  for (const v of variants) {
    choices.push({
      id: v.id,
      label: v.label?.trim() || 'Alternate',
      value: v.value.trim(),
    });
  }
  return choices;
}

const DOC_MATCH_GROUPS: Array<{ key: string; re: RegExp }> = [
  { key: 'cv', re: /\b(cv|resume|résumé|curriculum\s*vitae)\b/i },
  { key: 'transcript', re: /\b(transcript|academic\s*record|grade\s*sheet|statement\s*of\s*result|cgpa)\b/i },
  { key: 'id', re: /\b(passport|national\s*id|government\s*id|identity|nin)\b/i },
  { key: 'letter', re: /\b(reference\s*letter|recommendation|cover\s*letter|motivation\s*letter|intro(duction)?\s*letter|siwes\s*letter)\b/i },
  { key: 'certificate', re: /\b(certificate|degree|diploma|proof\s*of\s*enrollment|admission\s*letter)\b/i },
  { key: 'photo', re: /\b(headshot|passport\s*photo|photograph|portrait|photo)\b/i },
  { key: 'writing', re: /\b(essay|writing\s*sample|personal\s*statement|sop|proposal)\b/i },
];

export function getDocGroupKey(text: string): string | null {
  for (const g of DOC_MATCH_GROUPS) {
    if (g.re.test(text)) return g.key;
  }
  return null;
}

export function getMatchingDocs(
  state: VigilState,
  reqKey: string,
  reqLabel = ''
): DocumentRecord[] {
  const hay = `${reqKey} ${reqLabel}`.toLowerCase();
  const exactGroup = getDocGroupKey(hay);
  const direct = state.docs.filter((doc) => {
    if (doc.k === reqKey) return true;
    if (exactGroup) {
      const docGroup = getDocGroupKey(`${doc.k} ${doc.l} ${doc.n}`);
      if (docGroup === exactGroup) return true;
    }
    return false;
  });
  if (direct.length > 0) return direct;

  // Fallback for generic upload inputs like "Upload Document", "Attachment", "Supporting File"
  const isGenericUpload =
    !exactGroup &&
    /\b(document|attachment|supporting|upload|file|submission)\b/i.test(hay) &&
    !/\b(photo|headshot|signature|receipt|payment|passport|id\b|transcript|recommendation|reference)\b/i.test(hay);
  if (isGenericUpload && state.docs.length > 0) {
    const cvDocs = state.docs.filter((d) => getDocGroupKey(`${d.k} ${d.l} ${d.n}`) === 'cv');
    return cvDocs.length > 0 ? cvDocs : state.docs;
  }
  return [];
}

/**
 * Resolves the effective profile for a specific opportunity by applying any
 * per-application alternate choices stored in `item.ans`.
 */
export function resolveProfileForItem(
  state: VigilState,
  item: Opportunity
): VigilState['p'] {
  const resolved: VigilState['p'] = { ...state.p };
  const ans = item.ans || {};
  for (const [k, v] of Object.entries(ans)) {
    const trimmed = typeof v === 'string' ? v.trim() : '';
    if (!trimmed) continue;
    if (k in resolved || (state.variants || []).some((vr) => vr.key === k)) {
      resolved[k] = trimmed;
    }
  }
  return resolved;
}

/**
 * Resolves documents for a specific opportunity so chosen variants (e.g. "School CV")
 * are sent exclusively over competing versions of the same document category.
 */
export function resolveDocsForItem(
  state: VigilState,
  item: Opportunity
): DocumentRecord[] {
  const choices = item.docChoices || {};
  const chosenIds = new Set(Object.values(choices).filter(Boolean));
  if (chosenIds.size === 0) return state.docs;

  // Determine which doc groups have an explicit per-application selection
  const overriddenGroups = new Set<string>();
  const overriddenKeys = new Set<string>(Object.keys(choices));
  for (const [reqKey, docId] of Object.entries(choices)) {
    if (!docId) continue;
    const req = (item.req || []).find((r) => r.k === reqKey);
    const group = getDocGroupKey(`${reqKey} ${req?.l || ''}`);
    if (group) overriddenGroups.add(group);
  }

  return state.docs.filter((doc) => {
    if (chosenIds.has(doc.id)) return true;
    if (overriddenKeys.has(doc.k)) return false;
    const docGroup = getDocGroupKey(`${doc.k} ${doc.l} ${doc.n}`);
    if (docGroup && overriddenGroups.has(docGroup)) return false;
    return true;
  });
}
