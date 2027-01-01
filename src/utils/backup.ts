import { DEFAULT_SOURCES, INITIAL_STATE } from '../constants/vigil';
import type {
  AwardRecord,
  DiscoverySource,
  DocumentRecord,
  EssaySnippet,
  ExtraDetail,
  Opportunity,
  ProfileVariant,
  RefereeRecord,
  VigilState,
  WritingTone,
} from '../types/vigil';
import { normalizeTaste, todayKey } from './vigil';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_TONES = new Set<WritingTone>([
  'natural',
  'warm',
  'concise',
  'confident',
  'academic',
]);

export interface VigilBackupPayload {
  app: 'vigil';
  version: 2;
  exportedAt: string;
  state: VigilState;
}

export interface VigilBackupSummary {
  name: string;
  items: number;
  essays: number;
  awards: number;
  referees: number;
  docs: number;
  extra: number;
  exportedAt?: string;
}

export interface ParsedVigilBackup {
  state: VigilState;
  exportedAt?: string;
  summary: VigilBackupSummary;
}

function stripDangerousKeys<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripDangerousKeys(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      out[k] = stripDangerousKeys(v);
    }
    return out as T;
  }
  return input;
}

export function exportVigilBackup(state: VigilState): string {
  const payload: VigilBackupPayload = {
    app: 'vigil',
    version: 2,
    exportedAt: new Date().toISOString(),
    state: stripDangerousKeys(state),
  };
  const filename = `vigil-backup-${todayKey()}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return filename;
}

export function parseVigilBackup(rawText: string): ParsedVigilBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('That file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Backup file must be a JSON object.');
  }

  const root = stripDangerousKeys(parsed as Record<string, unknown>);
  const candidateRaw =
    root.state && typeof root.state === 'object' && !Array.isArray(root.state)
      ? (root.state as Record<string, unknown>)
      : root;

  const looksLikeVigil =
    root.app === 'vigil' ||
    'p' in candidateRaw ||
    'items' in candidateRaw ||
    'essays' in candidateRaw ||
    'awards' in candidateRaw;

  if (!looksLikeVigil) {
    throw new Error('This file does not look like a Vigil backup.');
  }

  const merged: VigilState = {
    ...INITIAL_STATE,
    ...(candidateRaw as Partial<VigilState>),
  };

  merged.p =
    candidateRaw.p && typeof candidateRaw.p === 'object' && !Array.isArray(candidateRaw.p)
      ? Object.fromEntries(
          Object.entries(candidateRaw.p as Record<string, unknown>).filter(
            (entry): entry is [string, string] =>
              !FORBIDDEN_KEYS.has(entry[0]) && typeof entry[1] === 'string'
          )
        )
      : {};

  merged.items = Array.isArray(candidateRaw.items)
    ? (candidateRaw.items as Opportunity[])
        .filter((i) => i && typeof i === 'object' && typeof i.id === 'string' && typeof i.title === 'string')
        .map((i) => ({ ...i, st: i.st === 'busy' ? 'need' : i.st || 'new', ans: i.ans && typeof i.ans === 'object' ? i.ans : {}, req: Array.isArray(i.req) ? i.req : [], fit: Array.isArray(i.fit) ? i.fit : [] }))
    : [];

  merged.essays = Array.isArray(candidateRaw.essays)
    ? (candidateRaw.essays as EssaySnippet[]).filter((e) => e && typeof e.title === 'string' && typeof e.body === 'string')
    : [];

  merged.awards = Array.isArray(candidateRaw.awards)
    ? (candidateRaw.awards as AwardRecord[]).filter((a) => a && typeof a.title === 'string')
    : [];

  merged.referees = Array.isArray(candidateRaw.referees)
    ? (candidateRaw.referees as RefereeRecord[]).filter((r) => r && typeof r.name === 'string')
    : [];

  merged.extra = Array.isArray(candidateRaw.extra)
    ? (candidateRaw.extra as ExtraDetail[]).filter((x) => x && typeof x.l === 'string')
    : [];

  merged.variants = Array.isArray(candidateRaw.variants)
    ? (candidateRaw.variants as ProfileVariant[]).filter((v) => v && typeof v.key === 'string' && typeof v.value === 'string')
    : [];

  merged.docs = Array.isArray(candidateRaw.docs)
    ? (candidateRaw.docs as DocumentRecord[]).filter((d) => d && typeof d.n === 'string')
    : [];

  merged.sources =
    Array.isArray(candidateRaw.sources) && candidateRaw.sources.length > 0
      ? (candidateRaw.sources as DiscoverySource[]).filter((s) => s && typeof s.url === 'string')
      : DEFAULT_SOURCES;

  merged.inbox = Array.isArray(candidateRaw.inbox) ? candidateRaw.inbox.slice(0, 60) : [];
  merged.kinds = Array.isArray(candidateRaw.kinds) ? candidateRaw.kinds.filter((s) => typeof s === 'string') : INITIAL_STATE.kinds;
  merged.dest = Array.isArray(candidateRaw.dest) ? candidateRaw.dest.filter((s) => typeof s === 'string') : [];
  merged.domains = Array.isArray(candidateRaw.domains) ? candidateRaw.domains.filter((s) => typeof s === 'string') : [];
  merged.strictMatch = candidateRaw.strictMatch !== false;
  merged.autoSearch = candidateRaw.autoSearch !== false;
  merged.writingTone =
    typeof candidateRaw.writingTone === 'string' && VALID_TONES.has(candidateRaw.writingTone as WritingTone)
      ? (candidateRaw.writingTone as WritingTone)
      : 'natural';
  merged.writingStyleNote =
    typeof candidateRaw.writingStyleNote === 'string'
      ? candidateRaw.writingStyleNote.slice(0, 300)
      : '';
  merged.taste = normalizeTaste(candidateRaw.taste as VigilState['taste']);

  const exportedAt = typeof root.exportedAt === 'string' ? root.exportedAt : undefined;

  return {
    state: merged,
    exportedAt,
    summary: {
      name: merged.p.name?.trim() || 'Unnamed profile',
      items: merged.items.length,
      essays: merged.essays.length,
      awards: merged.awards.length,
      referees: merged.referees.length,
      docs: merged.docs.length,
      extra: merged.extra.length,
      exportedAt,
    },
  };
}

export function mergeVigilBackup(current: VigilState, incoming: VigilState): VigilState {
  const nextProfile: VigilState['p'] = { ...current.p };
  for (const [k, v] of Object.entries(incoming.p || {})) {
    if (!nextProfile[k]?.trim() && v?.trim()) {
      nextProfile[k] = v.trim();
    }
  }

  const seenItemUrls = new Set(current.items.map((i) => (i.url || '').toLowerCase()).filter(Boolean));
  const seenItemIds = new Set(current.items.map((i) => i.id));
  const mergedItems = [
    ...current.items,
    ...incoming.items.filter(
      (i) => !seenItemIds.has(i.id) && !(i.url && seenItemUrls.has(i.url.toLowerCase()))
    ),
  ];

  const seenEssayKeys = new Set(current.essays.map((e) => `${e.title.toLowerCase()}::${e.body.slice(0, 40)}`));
  const mergedEssays = [
    ...current.essays,
    ...incoming.essays.filter((e) => !seenEssayKeys.has(`${e.title.toLowerCase()}::${e.body.slice(0, 40)}`)),
  ];

  const seenAwardKeys = new Set(current.awards.map((a) => `${a.title.toLowerCase()}::${(a.year || '').trim()}`));
  const mergedAwards = [
    ...current.awards,
    ...incoming.awards.filter((a) => !seenAwardKeys.has(`${a.title.toLowerCase()}::${(a.year || '').trim()}`)),
  ];

  const seenRefKeys = new Set(current.referees.map((r) => `${r.name.toLowerCase()}::${(r.email || '').toLowerCase()}`));
  const mergedReferees = [
    ...current.referees,
    ...incoming.referees.filter((r) => !seenRefKeys.has(`${r.name.toLowerCase()}::${(r.email || '').toLowerCase()}`)),
  ];

  const seenExtraKeys = new Set(current.extra.map((x) => `${x.l.toLowerCase()}::${x.v.toLowerCase()}`));
  const mergedExtra = [
    ...current.extra,
    ...incoming.extra.filter((x) => !seenExtraKeys.has(`${x.l.toLowerCase()}::${x.v.toLowerCase()}`)),
  ];

  const seenDocNames = new Set(current.docs.map((d) => `${d.k}::${d.n.toLowerCase()}`));
  const mergedDocs = [
    ...current.docs,
    ...incoming.docs.filter((d) => !seenDocNames.has(`${d.k}::${d.n.toLowerCase()}`)),
  ];

  const seenSourceUrls = new Set(current.sources.map((s) => s.url.toLowerCase()));
  const mergedSources = [
    ...current.sources,
    ...incoming.sources.filter((s) => !seenSourceUrls.has(s.url.toLowerCase())),
  ];

  return {
    ...current,
    p: nextProfile,
    items: mergedItems,
    essays: mergedEssays,
    awards: mergedAwards,
    referees: mergedReferees,
    extra: mergedExtra,
    docs: mergedDocs,
    sources: mergedSources,
    writingTone: current.writingTone || incoming.writingTone || 'natural',
    writingStyleNote: current.writingStyleNote?.trim() || incoming.writingStyleNote?.trim() || '',
    taste: normalizeTaste({
      mutedProviders: [
        ...(current.taste?.mutedProviders || []),
        ...(incoming.taste?.mutedProviders || []),
      ],
      mutedCategories: [
        ...(current.taste?.mutedCategories || []),
        ...(incoming.taste?.mutedCategories || []),
      ],
      mutedKeywords: [
        ...(current.taste?.mutedKeywords || []),
        ...(incoming.taste?.mutedKeywords || []),
      ],
      likedCategories: [
        ...(current.taste?.likedCategories || []),
        ...(incoming.taste?.likedCategories || []),
      ],
      likedProviders: [
        ...(current.taste?.likedProviders || []),
        ...(incoming.taste?.likedProviders || []),
      ],
      recentFeedback: [
        ...(current.taste?.recentFeedback || []),
        ...(incoming.taste?.recentFeedback || []),
      ],
    }),
  };
}
