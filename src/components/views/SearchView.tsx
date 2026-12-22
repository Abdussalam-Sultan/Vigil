import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DESTINATIONS,
  KINDS,
  LEVELS,
  STATUS_LABELS,
} from '../../constants/vigil';
import type {
  DiscoveryRunLog,
  Opportunity,
  OpportunityStatus,
  VigilState,
} from '../../types/vigil';
import { daysUntil, isSafeHttpsUrl } from '../../utils/vigil';
import { ClearableInput } from '../ui/ClearableInput';

interface SearchViewProps {
  state: VigilState;
  runs: DiscoveryRunLog[];
  busy: boolean;
  scanMessage?: string;
  onRunScan: () => void;
  onCancelScan: () => void;
  onToggleMulti: (field: 'kinds' | 'dest', value: string) => void;
  onSetLevel: (level: string) => void;
  onUpdateQuery: (q: string) => void;
  onSetMinMatch: (minMatch: number) => void;
  onOpenItem: (item: Opportunity) => void;
  onOpenAddUrl: () => void;
  onGoToToday: () => void;
  onOpenSources: () => void;
}

const LOCAL_STATUS_FILTERS: Array<{ key: 'all' | OpportunityStatus; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'new', label: 'Waiting' },
  { key: 'need', label: 'Needs you' },
  { key: 'ready', label: 'Ready' },
  { key: 'done', label: 'Submitted' },
  { key: 'skip', label: 'Skipped' },
];

function formatRelativeTime(iso?: string): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60_000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function matchesLibraryQuery(item: Opportunity, rawQuery: string): boolean {
  const tokens = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return true;

  const haystack = [
    item.title,
    item.provider,
    item.category,
    item.amount,
    item.deadline,
    item.url,
    item.watch,
    STATUS_LABELS[item.st],
    ...(item.fit || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return tokens.every((tok) => haystack.includes(tok));
}

export function SearchView({
  state,
  runs,
  busy,
  scanMessage,
  onRunScan,
  onCancelScan,
  onToggleMulti,
  onSetLevel,
  onUpdateQuery,
  onSetMinMatch,
  onOpenItem,
  onOpenAddUrl,
  onGoToToday,
  onOpenSources,
}: SearchViewProps) {
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [localQuery, setLocalQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OpportunityStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const enabledSourcesCount = state.sources.filter((s) => s.enabled).length;
  const waitingCount = useMemo(
    () => state.items.filter((i) => i.st === 'new').length,
    [state.items]
  );

  const summaryText = useMemo(() => {
    const kindsLabel =
      state.kinds.length === 0
        ? 'All types'
        : state.kinds.length <= 2
          ? state.kinds.join(', ')
          : `${state.kinds.slice(0, 2).join(', ')} +${state.kinds.length - 2}`;
    const parts = [
      kindsLabel,
      state.level || 'Any level',
      state.dest.length > 0 ? state.dest.slice(0, 2).join(', ') : 'Anywhere',
      `${state.minMatch}%+ fit`,
    ];
    return parts.join(' · ');
  }, [state.kinds, state.level, state.dest, state.minMatch]);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    for (const item of state.items) {
      if (item.category?.trim()) seen.add(item.category.trim());
    }
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [state.items]);

  const baseMatched = useMemo(() => {
    return state.items.filter((item) => {
      if (!matchesLibraryQuery(item, localQuery)) return false;
      if (
        categoryFilter !== 'all' &&
        (item.category || '').trim().toLowerCase() !== categoryFilter.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [state.items, localQuery, categoryFilter]);

  const statusCounts = useMemo(() => {
    const map: Record<string, number> = { all: baseMatched.length };
    for (const item of baseMatched) {
      const k = item.st === 'busy' ? 'ready' : item.st;
      map[k] = (map[k] || 0) + 1;
    }
    return map;
  }, [baseMatched]);

  const results = useMemo(() => {
    const filtered =
      statusFilter === 'all'
        ? baseMatched
        : baseMatched.filter((item) =>
            statusFilter === 'ready'
              ? item.st === 'ready' || item.st === 'busy'
              : item.st === statusFilter
          );
    return [...filtered].sort((a, b) => {
      const fitDiff = (Number(b.match) || 0) - (Number(a.match) || 0);
      if (fitDiff !== 0) return fitDiff;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }, [baseMatched, statusFilter]);

  const hasLocalFilter =
    localQuery.trim().length > 0 ||
    statusFilter !== 'all' ||
    categoryFilter !== 'all';

  const clearLocalFilters = () => {
    setLocalQuery('');
    setStatusFilter('all');
    setCategoryFilter('all');
  };

  const recentRuns = runs.slice(0, 3);
  const lastRun = recentRuns[0];

  return (
    <div className="anim-fade-up">
      {/* Page Header */}
      <div className="mb-[20px] flex items-end justify-between gap-[12px]">
        <div className="min-w-0">
          <h1 className="font-display mb-[4px] text-[28px] font-bold tracking-[-0.025em] sm:text-[32px]">
            Search
          </h1>
          <p className="m-0 text-[14.5px] text-[var(--mu)]">
            Find new verified matches anytime, even with items waiting.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddUrl}
          className="inline-flex min-h-[42px] cursor-pointer items-center gap-[5px] rounded-[12px] border-0 bg-[var(--pr)] px-[14px] py-[9px] text-[13.5px] font-semibold text-[var(--pt)] whitespace-nowrap shrink-0 transition-opacity hover:opacity-92 active:scale-[0.97] lg:hidden"
        >
          <Plus className="h-[16px] w-[16px]" strokeWidth={2.4} />
          <span>Add link</span>
        </button>
      </div>

      {/* Section 1: Live Discovery from Official Sources */}
      <section className="vigil-card mb-[24px] rounded-[24px] border border-[var(--bd)]/75 p-[20px] sm:p-[24px]">
        <div className="mb-[14px] flex items-start justify-between gap-[12px]">
          <div className="min-w-0">
            <h2 className="font-display text-[18px] font-bold text-[var(--tx)] sm:text-[20px]">
              Discover new matches
            </h2>
            <p className="m-0 mt-[3px] text-[13.5px] text-[var(--mu)]">
              {enabledSourcesCount > 0
                ? `Searches the open web plus ${enabledSourcesCount} saved source${enabledSourcesCount === 1 ? '' : 's'}, skipping duplicates.`
                : 'Searches the open web for fresh opportunities and skips duplicates.'}
            </p>
          </div>
          {waitingCount > 0 && (
            <button
              type="button"
              onClick={onGoToToday}
              className="hidden cursor-pointer items-center gap-[4px] rounded-[10px] border border-[var(--bd)] bg-transparent px-[10px] py-[6px] text-[12.5px] font-semibold text-[var(--tx)] whitespace-nowrap shrink-0 transition-colors hover:bg-[var(--s2)]/70 sm:inline-flex"
            >
              <span className="tabular-nums">{waitingCount} in Today</span>
              <ChevronRight className="h-[14px] w-[14px] text-[var(--mu)]" />
            </button>
          )}
        </div>

        {/* Keyword Input + Search / Cancel Action */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) onRunScan();
          }}
          className="flex flex-col gap-[10px] sm:flex-row"
        >
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-[14px] h-[16px] w-[16px] -translate-y-1/2 text-[var(--mu)]"
            />
            <input
              type="text"
              value={state.q}
              onChange={(e) => onUpdateQuery(e.target.value)}
              placeholder="Optional focus (e.g. AI, renewable energy, fully funded)"
              aria-label="Search focus keywords"
              className="min-h-[48px] w-full rounded-[13px] border border-[var(--bd)] bg-[var(--bg)] py-[11px] pr-[38px] pl-[40px] text-[14.5px] text-[var(--tx)] placeholder:text-[var(--mu)]/75 focus:border-[var(--pr)] focus:bg-[var(--s)] focus:outline-none"
            />
            {state.q && (
              <button
                type="button"
                onClick={() => onUpdateQuery('')}
                aria-label="Clear focus keywords"
                className="absolute top-1/2 right-[8px] flex h-[30px] w-[30px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]"
              >
                <X className="h-[14px] w-[14px]" />
              </button>
            )}
          </div>

          {busy ? (
            <button
              type="button"
              onClick={onCancelScan}
              className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-[8px] rounded-[13px] border border-[var(--bd)] bg-[var(--s2)] px-[22px] text-[14.5px] font-semibold text-[var(--tx)] whitespace-nowrap shrink-0 transition-colors hover:border-[var(--rd)]/50 hover:text-[var(--rd)]"
            >
              <Loader2 className="h-[16px] w-[16px] animate-spin text-[var(--pr)]" />
              <span>Cancel search</span>
            </button>
          ) : (
            <button
              type="submit"
              className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-[7px] rounded-[13px] border-0 bg-[var(--pr)] px-[22px] text-[14.5px] font-semibold text-[var(--pt)] whitespace-nowrap shrink-0 transition-opacity hover:opacity-92 active:scale-[0.98]"
            >
              <Sparkles className="h-[15px] w-[15px]" />
              <span>Find matches</span>
            </button>
          )}
        </form>

        {/* Live Progress Strip */}
        {busy && (
          <div className="mt-[12px] flex items-center gap-[10px] rounded-[12px] bg-[var(--pl)]/45 px-[14px] py-[10px] text-[13.5px] font-medium text-[var(--tx)]">
            <Loader2 className="h-[15px] w-[15px] shrink-0 animate-spin text-[var(--pr)]" />
            <span className="truncate">{scanMessage || 'Searching the web for fresh matches…'}</span>
          </div>
        )}

        {/* Calm Filter Summary & Toggle */}
        <div className="mt-[14px] flex flex-wrap items-center justify-between gap-x-[12px] gap-y-[8px] border-t border-[var(--bd)]/80 pt-[14px]">
          <button
            type="button"
            onClick={() => setPrefsOpen((v) => !v)}
            aria-expanded={prefsOpen}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-[8px] border-0 bg-transparent p-0 text-left text-[13px] text-[var(--mu)] transition-colors hover:text-[var(--tx)]"
          >
            <SlidersHorizontal className="h-[14px] w-[14px] shrink-0 text-[var(--pr)]" />
            <span className="truncate">{summaryText}</span>
            <ChevronDown
              className={`h-[14px] w-[14px] shrink-0 transition-transform duration-150 ${
                prefsOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <button
            type="button"
            onClick={onOpenSources}
            className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-semibold text-[var(--pr)] whitespace-nowrap shrink-0 hover:underline"
          >
            Manage sources
          </button>
        </div>

        {/* Collapsible Discovery Preferences */}
        {prefsOpen && (
          <div className="mt-[16px] flex flex-col gap-[16px] border-t border-[var(--bd)]/80 pt-[16px] anim-fade-up">
            <div>
              <div className="mb-[8px] text-[12.5px] font-semibold text-[var(--tx)]">
                Opportunity types
              </div>
              <div className="flex flex-wrap gap-[7px]">
                {KINDS.map((kind) => {
                  const active = state.kinds.includes(kind);
                  return (
                    <button
                      key={kind}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onToggleMulti('kinds', kind)}
                      className={`inline-flex min-h-[36px] cursor-pointer items-center gap-[5px] rounded-[10px] border px-[11px] py-[6px] text-[13px] font-medium transition-colors ${
                        active
                          ? 'border-[var(--pr)] bg-[var(--pr)] text-[var(--pt)] font-semibold'
                          : 'border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] hover:border-[var(--pr)]/50'
                      }`}
                    >
                      {active && <Check className="h-[13px] w-[13px]" strokeWidth={2.5} />}
                      {kind}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-[16px] sm:grid-cols-2">
              <div>
                <div className="mb-[8px] text-[12.5px] font-semibold text-[var(--tx)]">
                  Study level
                </div>
                <div className="flex flex-wrap gap-[7px]">
                  {LEVELS.map((lvl) => {
                    const active = state.level === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onSetLevel(lvl)}
                        className={`min-h-[36px] cursor-pointer rounded-[10px] border px-[11px] py-[6px] text-[13px] font-medium transition-colors ${
                          active
                            ? 'border-[var(--pr)] bg-[var(--pl)] font-semibold text-[var(--pr)]'
                            : 'border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] hover:border-[var(--pr)]/50'
                        }`}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-[8px] flex items-baseline justify-between gap-[8px]">
                  <span className="text-[12.5px] font-semibold text-[var(--tx)]">
                    Minimum fit score
                  </span>
                  <span className="tabular-nums text-[13px] font-bold text-[var(--pr)]">
                    {state.minMatch}%+
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={95}
                  step={5}
                  value={state.minMatch}
                  onChange={(e) => onSetMinMatch(Number(e.target.value))}
                  aria-label="Minimum fit score"
                  className="mt-[6px] w-full accent-[var(--pr)]"
                />
                <div className="mt-[2px] flex justify-between text-[11.5px] text-[var(--mu)]">
                  <span>Broad (50%)</span>
                  <span>Strict (95%)</span>
                </div>
              </div>
            </div>

            <div>
              <div className="mb-[8px] text-[12.5px] font-semibold text-[var(--tx)]">
                Preferred locations
              </div>
              <div className="flex flex-wrap gap-[7px]">
                {DESTINATIONS.map((dest) => {
                  const active = state.dest.includes(dest);
                  return (
                    <button
                      key={dest}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onToggleMulti('dest', dest)}
                      className={`min-h-[36px] cursor-pointer rounded-[10px] border px-[11px] py-[6px] text-[13px] font-medium transition-colors ${
                        active
                          ? 'border-[var(--pr)] bg-[var(--pl)] font-semibold text-[var(--pr)]'
                          : 'border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] hover:border-[var(--pr)]/50'
                      }`}
                    >
                      {dest}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Recent Search Runs */}
        {recentRuns.length > 0 && (
          <div className="mt-[14px] border-t border-[var(--bd)]/80 pt-[12px]">
            {lastRun?.status === 'error' ? (
              <div className="flex items-start gap-[8px] text-[13px] text-[var(--warn-tx)]">
                <AlertCircle className="mt-[2px] h-[14px] w-[14px] shrink-0" />
                <span>
                  Last check had a hiccup ({formatRelativeTime(lastRun.finishedAt)}):{' '}
                  {lastRun.error || 'Could not reach one of the portals.'}
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-[14px] gap-y-[4px] text-[12.5px] text-[var(--mu)]">
                <span>
                  Last run{' '}
                  <strong className="font-semibold text-[var(--tx)]">
                    {formatRelativeTime(lastRun.finishedAt)}
                  </strong>
                  :{' '}
                  <span className="tabular-nums">
                    {lastRun.newCount} new · {lastRun.officialCount} official
                    {lastRun.duplicatesRemoved > 0
                      ? ` · ${lastRun.duplicatesRemoved} duplicates skipped`
                      : ''}
                  </span>
                </span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Section 2: Search All Saved & Waiting Opportunities */}
      <section>
        <div className="mb-[12px] flex items-baseline justify-between gap-[10px]">
          <h2 className="font-display text-[19px] font-bold text-[var(--tx)]">
            Browse everything saved
          </h2>
          <span className="tabular-nums text-[12.5px] text-[var(--mu)]">
            {results.length} of {state.items.length}
          </span>
        </div>

        <div className="mb-[12px] flex flex-col gap-[10px] sm:flex-row">
          <div className="min-w-0 flex-1">
            <ClearableInput
              value={localQuery}
              onChange={setLocalQuery}
              placeholder="Filter by title, provider, country, amount, or deadline…"
              ariaLabel="Search saved opportunities"
              className="border-[var(--bd)] bg-[var(--s)] py-[10px] text-[14.5px]"
            />
          </div>

          {categories.length > 1 && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="min-h-[44px] cursor-pointer rounded-[12px] border border-[var(--bd)] bg-[var(--s)] px-[12px] text-[13.5px] font-medium text-[var(--tx)] focus:border-[var(--pr)] focus:outline-none sm:max-w-[200px]"
            >
              <option value="all">All categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}
        </div>

        {state.items.length > 0 && (
          <div className="mb-[14px] flex items-center justify-between gap-[10px]">
            <div className="no-scrollbar -mx-[16px] flex flex-1 gap-[6px] overflow-x-auto px-[16px] pb-[2px] lg:mx-0 lg:px-0">
              {LOCAL_STATUS_FILTERS.map((opt) => {
                const count = statusCounts[opt.key] || 0;
                const active = statusFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStatusFilter(opt.key)}
                    className={`min-h-[36px] cursor-pointer whitespace-nowrap shrink-0 rounded-[10px] border px-[12px] py-[6px] text-[13px] font-semibold transition-colors ${
                      active
                        ? 'border-[var(--pr)] bg-[var(--pr)] text-[var(--pt)]'
                        : 'border-[var(--bd)] bg-[var(--s)] text-[var(--mu)] hover:text-[var(--tx)]'
                    }`}
                  >
                    {opt.label}
                    <span
                      className={`tabular-nums ml-[5px] ${
                        active ? 'text-[var(--pt)]/75' : 'text-[var(--mu)]/70'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            {hasLocalFilter && (
              <button
                type="button"
                onClick={clearLocalFilters}
                className="hidden cursor-pointer whitespace-nowrap shrink-0 border-0 bg-transparent px-[4px] py-[6px] text-[13px] font-semibold text-[var(--pr)] hover:underline sm:inline-block"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {state.items.length === 0 ? (
          <div className="vigil-card rounded-[22px] border border-[var(--bd)]/70 px-[24px] py-[40px] text-center">
            <h3 className="font-display mb-[6px] text-[18px] font-bold text-[var(--tx)]">
              Nothing saved yet
            </h3>
            <p className="m-0 mx-auto max-w-[320px] text-[14px] leading-[1.55] text-[var(--mu)]">
              Run a search above to discover fresh opportunities across the web, or paste any link directly.
            </p>
            <div className="mt-[18px] flex flex-wrap justify-center gap-[10px]">
              {!busy && (
                <button
                  type="button"
                  onClick={onRunScan}
                  className="min-h-[44px] cursor-pointer rounded-[12px] border-0 bg-[var(--pr)] px-[18px] text-[14px] font-semibold text-[var(--pt)]"
                >
                  Find matches
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAddUrl}
                className="min-h-[44px] cursor-pointer rounded-[12px] border border-[var(--bd)] bg-[var(--s)] px-[18px] text-[14px] font-semibold text-[var(--tx)] hover:bg-[var(--s2)]"
              >
                Paste a link
              </button>
            </div>
          </div>
        ) : results.length === 0 ? (
          <div className="vigil-card rounded-[22px] border border-[var(--bd)]/70 px-[24px] py-[36px] text-center">
            <h3 className="font-display mb-[5px] text-[17.5px] font-bold text-[var(--tx)]">
              No saved matches found
            </h3>
            <p className="m-0 mb-[16px] text-[14px] text-[var(--mu)]">
              Try a different keyword, clear your filters, or run an open-web search above.
            </p>
            <button
              type="button"
              onClick={clearLocalFilters}
              className="min-h-[42px] cursor-pointer rounded-[11px] border-0 bg-[var(--pr)] px-[18px] text-[13.5px] font-semibold text-[var(--pt)]"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="vigil-card overflow-hidden rounded-[22px] border border-[var(--bd)]/70 lg:grid lg:grid-cols-2 lg:gap-[12px] lg:overflow-visible lg:border-0 lg:bg-transparent lg:shadow-none">
            {results.map((item, idx) => {
              const d = daysUntil(item.deadline);
              const isUrgent = d !== null && d >= 0 && d <= 14;
              const isClosed = d !== null && d < 0;
              return (
                <div
                  key={item.id}
                  className={`flex items-center gap-[10px] px-[18px] py-[14px] transition-colors hover:bg-[var(--bg)]/60 lg:rounded-[18px] lg:border lg:border-[var(--bd)]/70 lg:bg-[var(--s)] lg:hover:border-[var(--pr)]/40 ${
                    idx < results.length - 1 ? 'border-b border-[var(--bd)] lg:border-b' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenItem(item)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-[10px] border-0 bg-transparent p-0 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-[8px]">
                        <h3 className="font-display truncate text-[15.5px] font-bold text-[var(--tx)]">
                          {item.title}
                        </h3>
                        <span className="tabular-nums shrink-0 text-[13px] font-semibold text-[var(--pr)]">
                          {Number(item.match) || 0}%
                        </span>
                      </div>
                      <p className="m-0 mt-[3px] truncate text-[13px] text-[var(--mu)]">
                        {item.provider}
                        {item.amount ? ` · ${item.amount}` : ''}
                      </p>
                      <p className="m-0 mt-[4px] text-[12px] font-semibold text-[var(--mu)]">
                        <span
                          className={
                            item.st === 'ready'
                              ? 'text-[var(--pr)]'
                              : item.st === 'need'
                                ? 'text-[var(--warn-tx)]'
                                : 'text-[var(--mu)]'
                          }
                        >
                          {STATUS_LABELS[item.st]}
                        </span>
                        {item.category ? ` · ${item.category}` : ''}
                        {d !== null && (
                          <span
                            className={`tabular-nums ${
                              isUrgent
                                ? 'text-[var(--rd)]'
                                : isClosed
                                  ? 'text-[var(--mu)]/70'
                                  : ''
                            }`}
                          >
                            {' · '}
                            {isClosed ? 'Closed' : `${d}d left`}
                          </span>
                        )}
                      </p>
                    </div>
                    <ChevronRight className="h-[17px] w-[17px] shrink-0 text-[var(--mu)]/55" />
                  </button>

                  {isSafeHttpsUrl(item.url) && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open official page for ${item.title}`}
                      className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[10px] border border-[var(--bd)] text-[var(--mu)] transition-colors hover:border-[var(--pr)] hover:text-[var(--pr)]"
                    >
                      <ArrowUpRight className="h-[15px] w-[15px]" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
