import { useMemo, useState, type CSSProperties } from 'react';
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
import { CustomSelect } from '../ui/CustomSelect';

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
  onOpenSources,
}: SearchViewProps) {
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [libraryFiltersOpen, setLibraryFiltersOpen] = useState(false);
  const [localQuery, setLocalQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OpportunityStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const enabledSourcesCount = state.sources.filter((s) => s.enabled).length;
  const activeFilterCount =
    state.kinds.length + (state.level ? 1 : 0) + state.dest.length;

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

  const lastRun = runs[0];

  return (
    <div className="mx-auto max-w-[780px]">
      {/* Minimal Header */}
      <div className="mb-[18px] flex items-center justify-between gap-[12px]">
        <h1 className="font-display m-0 text-[28px] font-bold tracking-[-0.025em] sm:text-[32px]">
          Search
        </h1>
        <div className="flex items-center gap-[8px]">
          {lastRun?.status === 'error' && (
            <button
              type="button"
              onClick={onOpenSources}
              className="vigil-press inline-flex min-h-[38px] cursor-pointer items-center gap-[5px] rounded-full border border-[var(--bd)] bg-transparent px-[12px] text-[12.5px] font-medium text-[var(--warn-tx)] whitespace-nowrap hover:bg-[var(--s2)]/60"
            >
              <AlertCircle className="h-[14px] w-[14px]" />
              <span>Retry check</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAddUrl}
            aria-label="Add opportunity from link"
            className="vigil-press flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full border-0 bg-[var(--pr)] text-[var(--pt)] shrink-0 hover:opacity-92 lg:hidden"
          >
            <Plus className="h-[18px] w-[18px]" strokeWidth={2.4} />
          </button>
        </div>
      </div>

      {/* Primary Open-Web Search */}
      <section className="vigil-card mb-[24px] rounded-[14px] p-[14px] sm:p-[16px]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) onRunScan();
          }}
          className="flex items-center gap-[8px]"
        >
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-[12px] h-[16px] w-[16px] -translate-y-1/2 text-[var(--mu)]"
            />
            <input
              type="text"
              value={state.q}
              onChange={(e) => onUpdateQuery(e.target.value)}
              placeholder="Keywords (e.g. AI, fully funded, SIWES)"
              aria-label="Search focus keywords"
              className="vigil-input pr-[36px] pl-[36px]"
            />
            {state.q && (
              <button
                type="button"
                onClick={() => onUpdateQuery('')}
                aria-label="Clear focus keywords"
                className="absolute top-1/2 right-[6px] flex h-[30px] w-[30px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]"
              >
                <X className="h-[14px] w-[14px]" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setPrefsOpen((v) => !v)}
            aria-expanded={prefsOpen}
            aria-label="Toggle search filters"
            className={`vigil-press relative flex h-[42px] w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-[10px] border ${
              prefsOpen
                ? 'border-[var(--pr)] bg-[var(--pl)] text-[var(--pr)]'
                : 'border-[var(--bd)] bg-[var(--s)] text-[var(--tx)] hover:border-[var(--bd-strong)]'
            }`}
          >
            <SlidersHorizontal className="h-[16px] w-[16px]" />
            {activeFilterCount > 0 && !prefsOpen && (
              <span className="absolute top-[8px] right-[8px] h-[6px] w-[6px] rounded-full bg-[var(--pr)]" />
            )}
          </button>

          {busy ? (
            <button
              type="button"
              onClick={onCancelScan}
              className="vigil-press inline-flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center gap-[6px] rounded-[10px] border border-[var(--bd)] bg-[var(--s2)] px-[14px] text-[13.5px] font-semibold text-[var(--tx)] whitespace-nowrap hover:text-[var(--rd)]"
            >
              <Loader2 className="h-[14px] w-[14px] animate-spin text-[var(--pr)]" />
              <span className="hidden sm:inline">Cancel</span>
            </button>
          ) : (
            <button
              type="submit"
              className="vigil-press inline-flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center gap-[6px] rounded-[10px] border-0 bg-[var(--pr)] px-[16px] text-[13.5px] font-semibold text-[var(--pt)] whitespace-nowrap hover:opacity-92"
            >
              <Sparkles className="h-[14px] w-[14px]" />
              <span>Find</span>
            </button>
          )}
        </form>

        {busy && (
          <p className="m-0 mt-[10px] flex items-center gap-[8px] text-[13px] text-[var(--mu)]">
            <Loader2 className="h-[14px] w-[14px] shrink-0 animate-spin text-[var(--pr)]" />
            <span className="truncate">{scanMessage || 'Searching the web…'}</span>
          </p>
        )}

        {!busy && lastRun && lastRun.status === 'ok' && (
          <div className="mt-[10px] flex items-center justify-between gap-[8px] text-[12.5px] text-[var(--mu)]">
            <span>
              Last run {formatRelativeTime(lastRun.finishedAt)} · {lastRun.newCount} new
              {enabledSourcesCount > 0 ? ` · ${enabledSourcesCount} sources` : ''}
            </span>
            <button
              type="button"
              onClick={onOpenSources}
              className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--pr)] hover:underline"
            >
              Sources
            </button>
          </div>
        )}

        {!busy && (!lastRun || lastRun.status === 'error') && (
          <div className="mt-[10px] flex items-center justify-between gap-[8px] text-[12.5px] text-[var(--mu)]">
            <span className="truncate">
              {lastRun?.status === 'error'
                ? lastRun.error || 'Last search had a hiccup.'
                : 'Open-web search across live boards and feeds'}
            </span>
            <button
              type="button"
              onClick={onOpenSources}
              className="shrink-0 cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--pr)] hover:underline"
            >
              Sources
            </button>
          </div>
        )}

        {/* Collapsible Preferences */}
        {prefsOpen && (
          <div className="anim-panel-in mt-[16px] flex flex-col gap-[16px] border-t border-[var(--bd)]/80 pt-[16px]">
            <div>
              <div className="mb-[8px] text-[12.5px] font-semibold text-[var(--tx)]">
                Types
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
                  Level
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
                    Minimum fit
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
              </div>
            </div>

            <div>
              <div className="mb-[8px] text-[12.5px] font-semibold text-[var(--tx)]">
                Locations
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
      </section>

      {/* Saved Library */}
      <section>
        <div className="mb-[10px] flex items-center justify-between gap-[10px]">
          <h2 className="font-display m-0 text-[18px] font-bold text-[var(--tx)]">
            Saved
          </h2>
          <div className="flex items-center gap-[10px]">
            <span className="tabular-nums text-[12.5px] text-[var(--mu)]">
              {results.length}
            </span>
            {state.items.length > 0 && (
              <button
                type="button"
                onClick={() => setLibraryFiltersOpen((v) => !v)}
                aria-expanded={libraryFiltersOpen}
                className="inline-flex cursor-pointer items-center gap-[4px] border-0 bg-transparent p-0 text-[12.5px] font-semibold text-[var(--pr)]"
              >
                <span>Filter</span>
                <ChevronDown
                  className={`h-[14px] w-[14px] transition-transform ${
                    libraryFiltersOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}
          </div>
        </div>

        {(libraryFiltersOpen || hasLocalFilter) && state.items.length > 0 && (
          <div className="anim-panel-in mb-[12px] flex flex-col gap-[10px]">
            <div className="flex flex-col gap-[8px] sm:flex-row">
              <div className="min-w-0 flex-1">
                <ClearableInput
                  value={localQuery}
                  onChange={setLocalQuery}
                  placeholder="Filter saved items…"
                  ariaLabel="Search saved opportunities"
                />
              </div>
              {categories.length > 1 && (
                <CustomSelect
                  value={categoryFilter}
                  onChange={setCategoryFilter}
                  options={[
                    { value: 'all', label: 'All categories' },
                    ...categories.map((cat) => ({ value: cat, label: cat })),
                  ]}
                  ariaLabel="Filter by category"
                  align="right"
                  className="sm:w-[190px]"
                />
              )}
            </div>

            <div className="flex items-center justify-between gap-[8px]">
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
                      className={`min-h-[34px] cursor-pointer whitespace-nowrap shrink-0 rounded-[9px] border px-[11px] py-[5px] text-[12.5px] font-semibold transition-colors ${
                        active
                          ? 'border-[var(--pr)] bg-[var(--pr)] text-[var(--pt)]'
                          : 'border-[var(--bd)] bg-[var(--s)] text-[var(--mu)] hover:text-[var(--tx)]'
                      }`}
                    >
                      {opt.label}
                      <span
                        className={`tabular-nums ml-[4px] ${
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
                  className="cursor-pointer whitespace-nowrap shrink-0 border-0 bg-transparent px-[4px] py-[4px] text-[12.5px] font-semibold text-[var(--pr)] hover:underline"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        {state.items.length === 0 ? (
          <div className="rounded-[20px] border border-[var(--bd)]/60 bg-[var(--s)]/60 px-[22px] py-[36px] text-center">
            <p className="m-0 text-[14.5px] text-[var(--mu)]">
              Nothing saved yet. Run a search above or paste a link directly.
            </p>
            <div className="mt-[14px] flex justify-center gap-[10px]">
              <button
                type="button"
                onClick={onOpenAddUrl}
                className="min-h-[40px] cursor-pointer rounded-[11px] border border-[var(--bd)] bg-[var(--s)] px-[16px] text-[13.5px] font-semibold text-[var(--tx)]"
              >
                Paste a link
              </button>
            </div>
          </div>
        ) : results.length === 0 ? (
          <div className="rounded-[20px] border border-[var(--bd)]/60 bg-[var(--s)]/60 px-[22px] py-[32px] text-center">
            <p className="m-0 mb-[12px] text-[14px] text-[var(--mu)]">
              No saved items match those filters.
            </p>
            <button
              type="button"
              onClick={clearLocalFilters}
              className="min-h-[38px] cursor-pointer rounded-[10px] border-0 bg-[var(--pr)] px-[16px] text-[13px] font-semibold text-[var(--pt)]"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="vigil-card divide-y divide-[var(--bd)] overflow-hidden rounded-[14px]">
            {results.map((item, idx) => {
              const d = daysUntil(item.deadline);
              const isUrgent = d !== null && d >= 0 && d <= 14;
              const isClosed = d !== null && d < 0;
              return (
                <div
                  key={item.id}
                  style={{ '--stagger': idx } as CSSProperties}
                  className="group anim-stagger-item flex items-center gap-[8px] px-[16px] py-[13px] transition-colors hover:bg-[var(--bg)]/55"
                >
                  <button
                    type="button"
                    onClick={() => onOpenItem(item)}
                    className="flex min-h-[44px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-[10px] border-0 bg-transparent p-0 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-[10px]">
                        <h3 className="font-display m-0 truncate text-[15px] font-bold text-[var(--tx)] transition-colors group-hover:text-[var(--pr)]">
                          {item.title}
                        </h3>
                        <span className="tabular-nums shrink-0 text-[12.5px] font-semibold text-[var(--pr)]">
                          {Number(item.match) || 0}%
                        </span>
                      </div>
                      <p className="m-0 mt-[2px] truncate text-[13px] text-[var(--mu)]">
                        {item.provider}
                        {' · '}
                        <span
                          className={
                            item.st === 'ready'
                              ? 'text-[var(--pr)]'
                              : item.st === 'need'
                                ? 'text-[var(--warn-tx)]'
                                : ''
                          }
                        >
                          {STATUS_LABELS[item.st]}
                        </span>
                        {d !== null && (
                          <span
                            className={`tabular-nums ${
                              isUrgent ? 'text-[var(--rd)]' : isClosed ? 'opacity-65' : ''
                            }`}
                          >
                            {' · '}
                            {isClosed ? 'Closed' : `${d}d left`}
                          </span>
                        )}
                      </p>
                    </div>
                    <ChevronRight className="h-[16px] w-[16px] shrink-0 text-[var(--mu)]/45 transition-transform duration-150 group-hover:translate-x-[2px] group-hover:text-[var(--pr)]" />
                  </button>

                  {isSafeHttpsUrl(item.url) && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open official page for ${item.title}`}
                      className="vigil-press flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[10px] text-[var(--mu)] hover:bg-[var(--s2)]/70 hover:text-[var(--pr)]"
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
