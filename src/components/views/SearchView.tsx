import { useMemo, useState, type CSSProperties } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  ChevronDown,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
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
        <h1 className="font-display m-0 text-[27px] font-bold tracking-[-0.028em] sm:text-[31px]">
          Search
        </h1>
        <div className="flex items-center gap-[8px]">
          {lastRun?.status === 'error' && (
            <button
              type="button"
              onClick={onOpenSources}
              className="vigil-press inline-flex min-h-[38px] cursor-pointer items-center gap-[5px] rounded-[10px] border border-[var(--warn-bd)] bg-[var(--warn-bg)] px-[12px] text-[12.5px] font-medium text-[var(--warn-tx)] whitespace-nowrap hover:opacity-90"
            >
              <AlertCircle className="h-[14px] w-[14px]" />
              <span>Retry check</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAddUrl}
            aria-label="Add opportunity from link"
            className="vigil-press flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-[10px] border-0 bg-[var(--pr)] text-[var(--pt)] shrink-0 hover:opacity-90 lg:hidden"
          >
            <Plus className="h-[18px] w-[18px]" strokeWidth={2.3} />
          </button>
        </div>
      </div>

      {/* Primary Open-Web Search */}
      <section className="vigil-card mb-[26px] rounded-[14px] p-[14px] sm:p-[16px]">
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
                className="absolute top-1/2 right-[6px] flex h-[28px] w-[28px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-[7px] border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]"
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
              className="vigil-press inline-flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center gap-[6px] rounded-[10px] border-0 bg-[var(--pr)] px-[16px] text-[13.5px] font-semibold text-[var(--pt)] whitespace-nowrap hover:opacity-90"
            >
              <span>Find</span>
            </button>
          )}
        </form>

        {busy && (
          <p className="m-0 mt-[12px] flex items-start gap-[8px] text-[13px] leading-[1.45] text-[var(--mu)]">
            <Loader2 className="mt-[2px] h-[14px] w-[14px] shrink-0 animate-spin text-[var(--pr)]" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{scanMessage || 'Searching the web…'}</span>
          </p>
        )}

        {!busy && lastRun && lastRun.status === 'ok' && (
          <div className="mt-[12px] flex flex-wrap items-center justify-between gap-x-[12px] gap-y-[4px] text-[12.5px] leading-[1.45] text-[var(--mu)]">
            <span className="tabular-nums">
              Last run {formatRelativeTime(lastRun.finishedAt)} · {lastRun.newCount} new
              {enabledSourcesCount > 0 ? ` · ${enabledSourcesCount} sources` : ''}
            </span>
            <button
              type="button"
              onClick={onOpenSources}
              className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-semibold text-[var(--pr)] hover:underline"
            >
              Sources
            </button>
          </div>
        )}

        {!busy && (!lastRun || lastRun.status === 'error') && (
          <div className="mt-[12px] flex items-start justify-between gap-[12px] text-[12.5px] leading-[1.45] text-[var(--mu)]">
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              {lastRun?.status === 'error'
                ? lastRun.error || 'Last search had a hiccup.'
                : 'Live search across public scholarship boards and feeds'}
            </span>
            <button
              type="button"
              onClick={onOpenSources}
              className="shrink-0 cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-semibold text-[var(--pr)] hover:underline"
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
                        className={`tabular-nums ml-[5px] ${
                          active ? 'text-[var(--pt)]/80' : 'text-[var(--mu)]'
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
          <div className="vigil-card rounded-[14px] px-[24px] py-[44px] text-center">
            <p className="m-0 text-[14.5px] leading-[1.55] text-[var(--mu)]">
              Nothing saved yet. Run a search above or paste a link directly.
            </p>
            <div className="mt-[16px] flex justify-center gap-[10px]">
              <button
                type="button"
                onClick={onOpenAddUrl}
                className="vigil-press min-h-[42px] cursor-pointer rounded-[10px] border border-[var(--bd)] bg-[var(--s)] px-[16px] text-[13.5px] font-semibold text-[var(--tx)] hover:border-[var(--bd-strong)]"
              >
                Paste a link
              </button>
            </div>
          </div>
        ) : results.length === 0 ? (
          <div className="vigil-card rounded-[14px] px-[24px] py-[38px] text-center">
            <p className="m-0 mb-[14px] text-[14px] text-[var(--mu)]">
              No saved items match those filters.
            </p>
            <button
              type="button"
              onClick={clearLocalFilters}
              className="vigil-press min-h-[40px] cursor-pointer rounded-[10px] border-0 bg-[var(--pr)] px-[16px] text-[13.5px] font-semibold text-[var(--pt)]"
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
                  className="group anim-stagger-item flex items-start gap-[10px] px-[16px] py-[15px] transition-colors hover:bg-[var(--s2)]/55 sm:px-[20px]"
                >
                  <button
                    type="button"
                    onClick={() => onOpenItem(item)}
                    className="flex min-h-[44px] min-w-0 flex-1 cursor-pointer flex-col items-start border-0 bg-transparent p-0 text-left"
                  >
                    <h3 className="font-display m-0 line-clamp-2 text-[15px] font-semibold leading-[1.35] text-[var(--tx)] transition-colors group-hover:text-[var(--pr)] [overflow-wrap:anywhere]">
                      {item.title}
                    </h3>
                    <div className="mt-[4px] flex flex-wrap items-center gap-x-[6px] gap-y-[2px] text-[13px] leading-[1.4] text-[var(--mu)]">
                      <span className="max-w-[240px] truncate sm:max-w-[320px]">
                        {item.provider}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          item.st === 'ready'
                            ? 'font-medium text-[var(--pr)]'
                            : item.st === 'need'
                              ? 'font-medium text-[var(--am)]'
                              : ''
                        }
                      >
                        {STATUS_LABELS[item.st]}
                      </span>
                      {d !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`tabular-nums ${
                              isUrgent ? 'font-medium text-[var(--rd)]' : isClosed ? 'text-[var(--mu)]' : ''
                            }`}
                          >
                            {isClosed ? 'Closed' : `${d}d left`}
                          </span>
                        </>
                      )}
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-[4px] pt-[1px]">
                    <span className="tabular-nums pr-[2px] text-[13px] font-semibold text-[var(--pr)]">
                      {Number(item.match) || 0}%
                    </span>
                    {isSafeHttpsUrl(item.url) && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open official page for ${item.title}`}
                        title="Open official page"
                        className="vigil-press flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[8px] text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]"
                      >
                        <ArrowUpRight className="h-[15px] w-[15px]" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
