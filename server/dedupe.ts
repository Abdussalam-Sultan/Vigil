import { sourceAuthorityScore } from './sources.ts';

export interface DeduplicableOpportunity {
  id: string;
  title: string;
  provider: string;
  url: string;
  deadline?: string;
  amount?: string;
  match?: number;
  sourceVerified?: boolean;
  isOfficialSource?: boolean;
}

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'ref',
  'source',
  'mc_cid',
  'mc_eid',
]);

export function canonicalizeUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    parsed.hash = '';
    parsed.hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '') || '/';
    parsed.pathname = cleanPath;
    return parsed.toString();
  } catch {
    return rawUrl.trim().toLowerCase().replace(/\/+$/, '');
  }
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'into',
  'program',
  'programme',
  'scholarship',
  'scholarships',
  'apply',
  'now',
  'call',
  'applications',
  'application',
  'international',
  'global',
  '2025',
  '2026',
  '2027',
  '2028',
]);

function tokenize(text: string): Set<string> {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  return new Set(cleaned);
}

export function jaccardSimilarity(a: string, b: string): number {
  const ta = tokenize(a);
  const tb = tokenize(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let intersect = 0;
  for (const tok of ta) {
    if (tb.has(tok)) intersect += 1;
  }
  const union = ta.size + tb.size - intersect;
  return union === 0 ? 0 : intersect / union;
}

export function isDuplicateOpportunity(
  candidate: DeduplicableOpportunity,
  existing: DeduplicableOpportunity
): boolean {
  if (canonicalizeUrl(candidate.url) === canonicalizeUrl(existing.url)) {
    return true;
  }

  const titleA = candidate.title.toLowerCase().trim();
  const titleB = existing.title.toLowerCase().trim();
  if (titleA === titleB) return true;

  const titleSim = jaccardSimilarity(candidate.title, existing.title);
  if (titleSim >= 0.78) return true;

  const combinedSim = jaccardSimilarity(
    `${candidate.title} ${candidate.provider}`,
    `${existing.title} ${existing.provider}`
  );
  if (combinedSim >= 0.72) return true;

  return false;
}

export function deduplicateOpportunities<T extends DeduplicableOpportunity>(
  candidates: T[],
  existing: DeduplicableOpportunity[] = []
): { unique: T[]; duplicatesRemoved: number } {
  const kept: T[] = [];
  let duplicatesRemoved = 0;

  for (const cand of candidates) {
    // Check against already persisted opportunities first
    if (existing.some((ex) => isDuplicateOpportunity(cand, ex))) {
      duplicatesRemoved += 1;
      continue;
    }

    const dupIdx = kept.findIndex((ex) => isDuplicateOpportunity(cand, ex));
    if (dupIdx === -1) {
      kept.push(cand);
    } else {
      duplicatesRemoved += 1;
      const prev = kept[dupIdx];
      const prevScore = sourceAuthorityScore(prev.url, prev.provider);
      const candScore = sourceAuthorityScore(cand.url, cand.provider);
      // Prefer the higher-authority official announcement URL when merging duplicates
      if (candScore > prevScore) {
        kept[dupIdx] = {
          ...prev,
          ...cand,
          deadline: cand.deadline || prev.deadline,
          amount: cand.amount && cand.amount !== 'See site' ? cand.amount : prev.amount,
        };
      }
    }
  }

  return { unique: kept, duplicatesRemoved };
}
