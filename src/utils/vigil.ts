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

export function hasRequirement(
  state: VigilState,
  item: Opportunity,
  key: string,
  fieldType?: string
): boolean {
  const answerVal = item.ans?.[key]?.trim();
  if (fieldType === 'file') {
    return Boolean(
      state.docs.some((d) => d.k === key) ||
        (key === 'cv' && state.docs.some((d) => /\b(cv|resume|résumé)\b/i.test(`${d.k} ${d.l} ${d.n}`))) ||
        (key === 'transcript' && state.docs.some((d) => /transcript|grade|result/i.test(`${d.k} ${d.l} ${d.n}`))) ||
        (key === 'id' && state.docs.some((d) => /passport|national\s*id|identity/i.test(`${d.k} ${d.l} ${d.n}`)))
    );
  }

  const firstRef = state.referees[0];
  const refereeMatch =
    Boolean(firstRef) &&
    ((key === 'referee_name' && Boolean(firstRef.name?.trim())) ||
      (key === 'referee_email' && Boolean(firstRef.email?.trim())) ||
      (key === 'referee_role' && Boolean(firstRef.role?.trim())) ||
      (key === 'referee_relation' && Boolean(firstRef.relation?.trim())));

  return Boolean(
    state.p[key]?.trim() ||
      state.extra.find((x) => x.k === key && x.v?.trim()) ||
      refereeMatch ||
      (key === 'bio' && state.essays.length > 0) ||
      answerVal ||
      (!fieldType && state.docs.some((d) => d.k === key))
  );
}

export function missingRequirements(state: VigilState, item: Opportunity) {
  return (item.req || []).filter((r) => !hasRequirement(state, item, r.k, r.t));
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
    merged.cadence = merged.cadence || 'daily';
    merged.minMatch = typeof merged.minMatch === 'number' ? merged.minMatch : 70;

    merged.items = (merged.items || []).map((item) =>
      item.st === 'busy' ? { ...item, st: 'need' } : item
    );

    return merged;
  } catch {
    return { ...INITIAL_STATE };
  }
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
  const exactGroup = getDocGroupKey(`${reqKey} ${reqLabel}`);
  return state.docs.filter((doc) => {
    if (doc.k === reqKey) return true;
    if (exactGroup) {
      const docGroup = getDocGroupKey(`${doc.k} ${doc.l} ${doc.n}`);
      if (docGroup === exactGroup) return true;
    }
    return false;
  });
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
