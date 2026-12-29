import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Circle,
  Info,
  Layers,
  List,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { TIER_LABELS } from '../../constants/vigil';
import type { AutomationJobSummary, Opportunity, VigilState } from '../../types/vigil';
import {
  daysUntil,
  greetingForHour,
  hasRequirement,
  missingProfileHighlights,
  missingRequirements,
  profileCompletion,
} from '../../utils/vigil';
import { CustomSelect } from '../ui/CustomSelect';

const QUEUE_FIT_OPTIONS = [
  { value: 0, label: 'Any fit' },
  { value: 70, label: '70%+ fit' },
  { value: 80, label: '80%+ fit' },
  { value: 90, label: '90%+ fit' },
];

const TODAY_VIEW_MODE_KEY = 'vigil_today_view_mode';

type TodayViewMode = 'stack' | 'list';
type QueueDeadlineFilter = 'all' | 'soon' | 'open';

interface ExitingCard {
  id: string;
  dir: 'left' | 'right';
  startX: number;
  startRot: number;
}

function readStoredViewMode(): TodayViewMode {
  try {
    const raw = window.localStorage.getItem(TODAY_VIEW_MODE_KEY);
    return raw === 'list' ? 'list' : 'stack';
  } catch {
    return 'stack';
  }
}

interface TodayViewProps {
  state: VigilState;
  automationJobs?: AutomationJobSummary[];
  busy: boolean;
  scanMessage?: string;
  onSkip: (item: Opportunity) => void;
  onApply: (item: Opportunity) => void;
  onScan: () => void;
  onCancelScan: () => void;
  onOpenSearch: () => void;
  onOpenProfile: () => void;
  onOpenQueue: () => void;
  onOpenPipe?: () => void;
  onOpenAddUrl: () => void;
  onBringToFront: (id: string) => void;
}

export function TodayView({
  state,
  automationJobs,
  busy,
  scanMessage,
  onSkip,
  onApply,
  onScan,
  onCancelScan,
  onOpenSearch,
  onOpenProfile,
  onOpenQueue,
  onOpenPipe,
  onOpenAddUrl,
  onBringToFront,
}: TodayViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [deadlineFilter, setDeadlineFilter] = useState<QueueDeadlineFilter>('all');
  const [minFitFilter, setMinFitFilter] = useState<number>(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [viewMode, setViewMode] = useState<TodayViewMode>(readStoredViewMode);
  const [exiting, setExiting] = useState<ExitingCard | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  const updateViewMode = (mode: TodayViewMode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(TODAY_VIEW_MODE_KEY, mode);
    } catch {
      // ignore storage quota errors
    }
  };

  const triggerCardAction = (
    item: Opportunity,
    dir: 'left' | 'right',
    startX = 0,
    startRot = 0
  ) => {
    if (exiting) return;
    setExiting({ id: item.id, dir, startX, startRot });
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      setExiting(null);
      if (dir === 'left') {
        onSkip(item);
      } else {
        onApply(item);
      }
    }, 215);
  };

  const allWaiting = useMemo(
    () => state.items.filter((i) => i.st === 'new'),
    [state.items]
  );

  const availableCategories = useMemo(() => {
    const seen = new Set<string>();
    for (const item of allWaiting) {
      if (item.category?.trim()) seen.add(item.category.trim());
    }
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [allWaiting]);

  const filteredWaiting = useMemo(() => {
    return allWaiting.filter((item) => {
      if (categoryFilter !== 'all') {
        const cat = (item.category || '').trim().toLowerCase();
        if (cat !== categoryFilter.toLowerCase()) return false;
      }
      if (minFitFilter > 0 && (Number(item.match) || 0) < minFitFilter) {
        return false;
      }
      if (deadlineFilter !== 'all') {
        const d = daysUntil(item.deadline);
        if (deadlineFilter === 'soon' && (d === null || d < 0 || d > 14)) return false;
        if (deadlineFilter === 'open' && d !== null && d < 0) return false;
      }
      return true;
    });
  }, [allWaiting, categoryFilter, deadlineFilter, minFitFilter]);

  const hasActiveFilters =
    categoryFilter !== 'all' || deadlineFilter !== 'all' || minFitFilter > 0;

  const clearFilters = () => {
    setCategoryFilter('all');
    setDeadlineFilter('all');
    setMinFitFilter(0);
  };

  const current = filteredWaiting[0];
  const upNext = filteredWaiting.slice(1);
  const isCurrentExiting = Boolean(current && exiting?.id === current.id);
  const completion = profileCompletion(state);
  const profileGaps = missingProfileHighlights(state).slice(0, 3);
  const greeting = greetingForHour(state.p.name);
  const dateLabel = new Date().toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  const activeCount = useMemo(
    () => state.items.filter((i) => i.st === 'need' || i.st === 'ready' || i.st === 'busy').length,
    [state.items]
  );
  const submittedCount = useMemo(
    () => state.items.filter((i) => i.st === 'done').length,
    [state.items]
  );
  const closingSoonCount = useMemo(
    () =>
      state.items.filter((i) => {
        if (i.st === 'done' || i.st === 'skip') return false;
        const d = daysUntil(i.deadline);
        return d !== null && d >= 0 && d <= 14;
      }).length,
    [state.items]
  );
  const runningJobsCount = useMemo(
    () =>
      (automationJobs || []).filter(
        (j) => j.status === 'running' || j.status === 'scheduled'
      ).length,
    [automationJobs]
  );

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-[24px]">
      {/* Main Focus Column */}
      <div className="min-w-0">
        {/* Clean, airy typographic hero: date + compact controls above, greeting below */}
        <section className="mb-[14px]">
          <div className="mb-[5px] flex items-center justify-between gap-[10px]">
            <p className="m-0 min-w-0 truncate text-[12.5px] font-medium text-[var(--mu)]">
              {dateLabel}
            </p>

            <div className="flex shrink-0 items-center gap-[6px]">
              {allWaiting.length > 0 && (
                <div
                  role="group"
                  aria-label="Queue layout"
                  className="inline-flex h-[36px] items-center rounded-full border border-[var(--bd)] bg-[var(--s)] p-[3px] shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => updateViewMode('stack')}
                    aria-pressed={viewMode === 'stack'}
                    aria-label="Stack view"
                    title="Stack view"
                    className={`vigil-press inline-flex h-[28px] cursor-pointer items-center gap-[4px] rounded-full border-0 px-[9px] text-[12px] font-semibold ${
                      viewMode === 'stack'
                        ? 'bg-[var(--pl)] text-[var(--pr)]'
                        : 'bg-transparent text-[var(--mu)] hover:text-[var(--tx)]'
                    }`}
                  >
                    <Layers className="h-[13.5px] w-[13.5px]" strokeWidth={2} />
                    <span className="hidden sm:inline">Stack</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateViewMode('list')}
                    aria-pressed={viewMode === 'list'}
                    aria-label="Show all cards"
                    title="Show all"
                    className={`vigil-press inline-flex h-[28px] cursor-pointer items-center gap-[4px] rounded-full border-0 px-[9px] text-[12px] font-semibold ${
                      viewMode === 'list'
                        ? 'bg-[var(--pl)] text-[var(--pr)]'
                        : 'bg-transparent text-[var(--mu)] hover:text-[var(--tx)]'
                    }`}
                  >
                    <List className="h-[13.5px] w-[13.5px]" strokeWidth={2} />
                    <span className="hidden sm:inline">All</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Search opportunities"
                title="Search"
                className="vigil-press flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full border border-[var(--bd)] bg-[var(--s)] text-[var(--tx)] shadow-xs hover:border-[var(--pr)]/45 hover:text-[var(--pr)]"
              >
                <Search className="h-[15px] w-[15px]" strokeWidth={1.9} />
              </button>

              {allWaiting.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFiltersOpen((prev) => !prev)}
                  aria-expanded={filtersOpen}
                  aria-label={
                    hasActiveFilters
                      ? `Filter queue (${filteredWaiting.length} matching)`
                      : 'Filter queue'
                  }
                  title={
                    hasActiveFilters
                      ? `Filtered (${filteredWaiting.length})`
                      : 'Filter'
                  }
                  className={`vigil-press relative flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full border shadow-xs ${
                    filtersOpen || hasActiveFilters
                      ? 'border-[var(--pr)]/40 bg-[var(--pl)] text-[var(--pr)]'
                      : 'border-[var(--bd)] bg-[var(--s)] text-[var(--tx)] hover:border-[var(--pr)]/45 hover:text-[var(--pr)]'
                  }`}
                >
                  <SlidersHorizontal className="h-[15px] w-[15px]" strokeWidth={1.9} />
                  {hasActiveFilters && (
                    <span
                      aria-hidden="true"
                      className="anim-pop absolute top-[5px] right-[5px] h-[6px] w-[6px] rounded-full bg-[var(--pr)]"
                    />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onOpenAddUrl}
                aria-label="Add opportunity from link"
                title="Add link"
                className="vigil-press flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full border-0 bg-[var(--pr)] text-[var(--pt)] shadow-xs hover:opacity-92 lg:hidden"
              >
                <Plus className="h-[17px] w-[17px]" strokeWidth={2.25} />
              </button>
            </div>
          </div>

          <h1 className="font-display m-0 overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(21px,5.2vw,29px)] font-bold leading-[1.14] tracking-[-0.03em] text-[var(--tx)]">
            {greeting}
          </h1>

          {/* Compact Today overview strip */}
          <div className="vigil-card mt-[11px] grid grid-cols-4 divide-x divide-[var(--bd)]/80 overflow-hidden rounded-[18px]">
            <button
              type="button"
              onClick={onOpenQueue}
              className="flex cursor-pointer flex-col items-start border-0 bg-transparent px-[11px] py-[8.5px] text-left transition-colors hover:bg-[var(--s2)]/65 sm:px-[14px]"
            >
              <span className="font-display tabular-nums text-[16.5px] font-bold leading-tight text-[var(--tx)] sm:text-[18px]">
                {allWaiting.length}
              </span>
              <span className="mt-[1px] truncate text-[10.5px] font-medium text-[var(--mu)] sm:text-[11.5px]">
                Waiting
              </span>
            </button>
            <button
              type="button"
              onClick={() => (onOpenPipe ? onOpenPipe() : onOpenQueue())}
              className="flex cursor-pointer flex-col items-start border-0 bg-transparent px-[11px] py-[8.5px] text-left transition-colors hover:bg-[var(--s2)]/65 sm:px-[14px]"
            >
              <span className="font-display tabular-nums text-[16.5px] font-bold leading-tight text-[var(--tx)] sm:text-[18px]">
                {activeCount}
              </span>
              <span className="mt-[1px] truncate text-[10.5px] font-medium text-[var(--mu)] sm:text-[11.5px]">
                Active
              </span>
            </button>
            <button
              type="button"
              onClick={() => (onOpenPipe ? onOpenPipe() : onOpenQueue())}
              className="flex cursor-pointer flex-col items-start border-0 bg-transparent px-[11px] py-[8.5px] text-left transition-colors hover:bg-[var(--s2)]/65 sm:px-[14px]"
            >
              <span
                className={`font-display tabular-nums text-[16.5px] font-bold leading-tight sm:text-[18px] ${
                  submittedCount > 0 ? 'text-[var(--pr)]' : 'text-[var(--tx)]'
                }`}
              >
                {submittedCount}
              </span>
              <span className="mt-[1px] truncate text-[10.5px] font-medium text-[var(--mu)] sm:text-[11.5px]">
                Submitted
              </span>
            </button>
            <button
              type="button"
              onClick={() => (onOpenPipe ? onOpenPipe() : onOpenQueue())}
              className="flex cursor-pointer flex-col items-start border-0 bg-transparent px-[11px] py-[8.5px] text-left transition-colors hover:bg-[var(--s2)]/65 sm:px-[14px]"
            >
              <span
                className={`font-display tabular-nums text-[16.5px] font-bold leading-tight sm:text-[18px] ${
                  runningJobsCount > 0
                    ? 'text-[var(--pr)]'
                    : closingSoonCount > 0
                      ? 'text-[var(--am)]'
                      : 'text-[var(--tx)]'
                }`}
              >
                {runningJobsCount > 0 ? runningJobsCount : closingSoonCount}
              </span>
              <span className="mt-[1px] truncate text-[10.5px] font-medium text-[var(--mu)] sm:text-[11.5px]">
                {runningJobsCount > 0 ? 'Auto runs' : 'Due ≤14d'}
              </span>
            </button>
          </div>

          {/* Active live search strip with Cancel */}
          {busy && (
            <div className="vigil-card anim-panel-in mt-[10px] flex items-center justify-between gap-[10px] rounded-[16px] px-[14px] py-[9px]">
              <div className="flex min-w-0 items-center gap-[9px]">
                <Loader2 className="h-[15px] w-[15px] shrink-0 animate-spin text-[var(--pr)]" />
                <span className="truncate text-[13px] font-medium text-[var(--tx)]">
                  {scanMessage || 'Searching the web for fresh matches…'}
                </span>
              </div>
              <button
                type="button"
                onClick={onCancelScan}
                className="vigil-press min-h-[32px] shrink-0 cursor-pointer whitespace-nowrap rounded-full border-0 bg-[var(--s2)] px-[12px] text-[12px] font-semibold text-[var(--tx)] hover:text-[var(--rd)]"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Collapsible Queue Filter Panel */}
          {filtersOpen && allWaiting.length > 0 && (
            <div className="vigil-card anim-panel-in mt-[10px] rounded-[20px] p-[14px]">
              <div className="mb-[9px] flex items-center justify-between gap-[8px]">
                <span className="text-[12.5px] font-semibold text-[var(--tx)]">
                  Filter waiting queue
                </span>
                <div className="flex items-center gap-[8px]">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-semibold text-[var(--pr)] hover:underline"
                    >
                      Clear all
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(false)}
                    aria-label="Close filters"
                    className="flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-[7px] border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]"
                  >
                    <X className="h-[14px] w-[14px]" />
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-[9px]">
                {availableCategories.length > 1 && (
                  <div className="no-scrollbar flex gap-[6px] overflow-x-auto pb-[2px]">
                    {['all', ...availableCategories].map((cat) => {
                      const active = categoryFilter === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategoryFilter(cat)}
                          className={`min-h-[32px] shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-[11px] py-[3px] text-[12px] font-medium transition-colors ${
                            active
                              ? 'border-[var(--pr)] bg-[var(--pr)] text-[var(--pt)]'
                              : 'border-[var(--bd)] bg-[var(--bg)] text-[var(--mu)] hover:text-[var(--tx)]'
                          }`}
                        >
                          {cat === 'all' ? 'All types' : cat}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-[6px]">
                  {(
                    [
                      ['all', 'Any deadline'],
                      ['soon', 'Closing ≤ 14d'],
                      ['open', 'Still open'],
                    ] as const
                  ).map(([key, label]) => {
                    const active = deadlineFilter === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setDeadlineFilter(key)}
                        className={`min-h-[32px] shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-[11px] py-[3px] text-[12px] font-medium transition-colors ${
                          active
                            ? 'border-[var(--pr)]/40 bg-[var(--pl)] font-semibold text-[var(--pr)]'
                            : 'border-[var(--bd)] bg-[var(--bg)] text-[var(--mu)] hover:text-[var(--tx)]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}

                  <CustomSelect
                    value={minFitFilter}
                    onChange={setMinFitFilter}
                    options={QUEUE_FIT_OPTIONS}
                    ariaLabel="Minimum fit score"
                    size="sm"
                    className="w-[116px] shrink-0"
                  />
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Main Match Card Stack / All-Visible List / Empty / Filtered-Out State */}
        {allWaiting.length === 0 ? (
          <div className="vigil-card anim-card-spring-in rounded-[22px] px-[22px] py-[38px] text-center">
            <h2 className="font-display mb-[6px] text-[20px] font-bold text-[var(--tx)]">
              {busy ? 'Looking for matches…' : 'You’re all caught up'}
            </h2>
            <p className="m-0 mx-auto max-w-[330px] text-[13.5px] leading-[1.5] text-[var(--mu)]">
              {busy
                ? 'Searching across the web for opportunities that fit your profile.'
                : `Next check at ${state.time}.`}
            </p>
            <div className="mt-[18px] flex flex-col gap-[8px] sm:mx-auto sm:max-w-[350px] sm:flex-row">
              {busy ? (
                <button
                  type="button"
                  onClick={onCancelScan}
                  className="min-h-[42px] flex-1 cursor-pointer rounded-full border border-[var(--bd)] bg-[var(--s2)] px-[16px] py-[8px] text-[13.5px] font-semibold text-[var(--tx)] transition-colors hover:text-[var(--rd)]"
                >
                  Cancel search
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onScan}
                  className="vigil-press inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-[7px] rounded-full border-0 bg-[var(--pr)] px-[18px] py-[8px] text-[13.5px] font-semibold text-[var(--pt)] shadow-xs hover:opacity-92"
                >
                  <RefreshCw className="h-[14px] w-[14px]" />
                  Find new matches
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAddUrl}
                className="vigil-press min-h-[42px] flex-1 cursor-pointer rounded-full border border-[var(--bd)] bg-[var(--s)] px-[18px] py-[8px] text-[13.5px] font-semibold text-[var(--tx)] hover:border-[var(--pr)]/45"
              >
                Paste a link
              </button>
            </div>
          </div>
        ) : !current ? (
          <div className="vigil-card anim-card-spring-in rounded-[22px] px-[22px] py-[34px] text-center">
            <h2 className="font-display mb-[6px] text-[18px] font-bold text-[var(--tx)]">
              No waiting matches fit these filters
            </h2>
            <p className="m-0 mb-[16px] text-[13.5px] text-[var(--mu)]">
              You still have {allWaiting.length} waiting item{allWaiting.length === 1 ? '' : 's'} in your queue.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="vigil-press min-h-[40px] cursor-pointer rounded-full border-0 bg-[var(--pr)] px-[20px] py-[8px] text-[13.5px] font-semibold text-[var(--pt)] shadow-xs"
            >
              Reset filters
            </button>
          </div>
        ) : viewMode === 'list' ? (
          <div>
            <div className="mb-[9px] flex items-center justify-between gap-[8px] px-[2px]">
              <span className="tabular-nums text-[12px] font-medium text-[var(--mu)]">
                Showing all {filteredWaiting.length} match{filteredWaiting.length === 1 ? '' : 'es'}
              </span>
              {busy ? (
                <button
                  type="button"
                  onClick={onCancelScan}
                  className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-semibold text-[var(--mu)] hover:text-[var(--rd)]"
                >
                  Cancel search
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onScan}
                  className="inline-flex cursor-pointer items-center gap-[5px] border-0 bg-transparent p-0 text-[12px] font-semibold text-[var(--pr)] hover:underline lg:hidden"
                >
                  <RefreshCw className="h-[12px] w-[12px]" />
                  Refresh
                </button>
              )}
            </div>

            <div className="flex flex-col gap-[10px]">
              {filteredWaiting.map((item, idx) => (
                <CompactQueueCard
                  key={item.id}
                  item={item}
                  index={idx}
                  state={state}
                  exitingDir={exiting?.id === item.id ? exiting.dir : null}
                  onAction={(dir) => triggerCardAction(item, dir)}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="relative overflow-x-clip">
            {/* Tactile peeking deck layers beneath the active card */}
            <div className={`relative ${upNext.length >= 2 ? 'pb-[18px]' : upNext.length === 1 ? 'pb-[10px]' : 'pb-[2px]'}`}>
              {upNext.length >= 2 && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-[2px] top-0 rounded-[22px] border border-[var(--card-bd)] bg-[var(--s)]/75 shadow-xs transition-all duration-300 ease-[cubic-bezier(0.22,1.25,0.36,1)] ${
                    upNext.length >= 2 ? 'bottom-[18px]' : 'bottom-0'
                  }`}
                  style={{
                    transformOrigin: 'bottom center',
                    transform: isCurrentExiting
                      ? 'translate3d(0, 9px, 0) scale(0.965)'
                      : 'translate3d(0, 17px, 0) scale(0.93)',
                    opacity: isCurrentExiting ? 0.72 : 0.42,
                  }}
                />
              )}
              {upNext.length >= 1 && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 rounded-[22px] border border-[var(--card-bd)] bg-[var(--s)] shadow-xs transition-all duration-300 ease-[cubic-bezier(0.22,1.25,0.36,1)] ${
                    upNext.length >= 2 ? 'bottom-[18px]' : 'bottom-[10px]'
                  }`}
                  style={{
                    transformOrigin: 'bottom center',
                    transform: isCurrentExiting
                      ? 'translate3d(0, 0px, 0) scale(1)'
                      : 'translate3d(0, 9px, 0) scale(0.965)',
                    opacity: isCurrentExiting ? 0.96 : 0.74,
                  }}
                />
              )}

              <MatchCard
                key={current.id}
                item={current}
                state={state}
                exiting={isCurrentExiting ? exiting : null}
                onAction={(dir, startX, startRot) =>
                  triggerCardAction(current, dir, startX, startRot)
                }
              />
            </div>

            {/* Quiet swipe hint + mobile queue controls */}
            <div className="mt-[8px] flex flex-col items-center gap-[2px]">
              <p className="m-0 text-[11.5px] text-[var(--mu)]">
                Swipe left to skip · right to prepare
              </p>
              <div className="flex flex-wrap items-center justify-center gap-[8px]">
                {upNext.length > 0 && (
                  <button
                    type="button"
                    onClick={() => updateViewMode('list')}
                    className="tabular-nums min-h-[36px] cursor-pointer rounded-[10px] border-0 bg-transparent px-[10px] py-[6px] text-[12.5px] font-semibold text-[var(--pr)] transition-colors hover:bg-[var(--pl)]/50"
                  >
                    See all {filteredWaiting.length} waiting
                  </button>
                )}
                {busy ? (
                  <button
                    type="button"
                    onClick={onCancelScan}
                    className="min-h-[36px] cursor-pointer rounded-[10px] border-0 bg-transparent px-[10px] py-[6px] text-[12.5px] font-semibold text-[var(--mu)] transition-colors hover:text-[var(--rd)]"
                  >
                    Cancel search
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onScan}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-[5px] rounded-[10px] border-0 bg-transparent px-[10px] py-[6px] text-[12.5px] font-medium text-[var(--mu)] transition-colors hover:bg-[var(--s2)]/70 hover:text-[var(--tx)] lg:hidden"
                  >
                    <RefreshCw className="h-[13px] w-[13px]" />
                    Refresh queue
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Calm Mobile Profile Completion Card */}
        {completion < 85 && (
          <button
            type="button"
            onClick={onOpenProfile}
            className="vigil-card vigil-press mt-[12px] flex w-full cursor-pointer items-center gap-[12px] rounded-[20px] px-[16px] py-[13px] text-left hover:border-[var(--pr)]/35 lg:hidden"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-[8px]">
                <span className="text-[13.5px] font-semibold text-[var(--tx)]">
                  Strengthen your profile
                </span>
                <span className="tabular-nums text-[12px] font-semibold text-[var(--pr)]">
                  {completion}%
                </span>
              </div>
              <div className="mt-[5px] h-[5px] overflow-hidden rounded-full bg-[var(--bd)]">
                <div
                  className="h-full rounded-full bg-[var(--pr)] transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  style={{ width: `${completion}%` }}
                />
              </div>
              {profileGaps.length > 0 && (
                <p className="m-0 mt-[5px] truncate text-[11.5px] text-[var(--mu)]">
                  Missing: {profileGaps.join(', ')}
                </p>
              )}
            </div>
            <span className="shrink-0 text-[12.5px] font-semibold text-[var(--pr)]">
              Update
            </span>
          </button>
        )}
      </div>

      {/* Desktop Companion Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:gap-[14px]">
        <div className="vigil-card rounded-[22px] p-[18px]">
          <div className="mb-[10px] flex items-baseline justify-between gap-[8px]">
            <h3 className="font-display text-[15.5px] font-bold text-[var(--tx)]">
              Up next
            </h3>
            <span className="tabular-nums text-[12px] text-[var(--mu)]">
              {upNext.length} more
            </span>
          </div>

          {upNext.length === 0 ? (
            <p className="m-0 text-[13px] leading-[1.45] text-[var(--mu)]">
              {hasActiveFilters
                ? 'No other waiting matches match your active filter.'
                : 'Your queue is clear. Run a live search or paste any link.'}
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-[var(--bd)]/80">
              {upNext.slice(0, 5).map((item) => {
                const d = daysUntil(item.deadline);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onBringToFront(item.id)}
                    className="group flex min-h-[50px] w-full cursor-pointer items-start justify-between gap-[10px] border-0 bg-transparent px-[2px] py-[10px] text-left transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 text-[13px] font-semibold leading-[1.3] text-[var(--tx)] transition-colors group-hover:text-[var(--pr)] [overflow-wrap:anywhere]">
                        {item.title}
                      </div>
                      <div className="mt-[2px] flex items-center gap-[6px] text-[11.5px] text-[var(--mu)]">
                        <span className="min-w-0 truncate">{item.provider}</span>
                        {d !== null && d >= 0 && (
                          <span className="shrink-0 whitespace-nowrap tabular-nums">· {d}d left</span>
                        )}
                      </div>
                    </div>
                    <span className="tabular-nums shrink-0 pt-[1px] text-[12.5px] font-semibold text-[var(--pr)]">
                      {Number(item.match) || 0}%
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {upNext.length > 5 && (
            <button
              type="button"
              onClick={onOpenQueue}
              className="mt-[6px] min-h-[34px] w-full cursor-pointer border-0 bg-transparent text-center text-[12.5px] font-semibold text-[var(--pr)] hover:underline"
            >
              View all {upNext.length} waiting
            </button>
          )}

          <div className="mt-[12px] flex gap-[8px]">
            {busy ? (
              <button
                type="button"
                onClick={onCancelScan}
                className="min-h-[38px] w-full cursor-pointer rounded-full border border-[var(--bd)] bg-[var(--s2)] px-[14px] py-[7px] text-[12.5px] font-semibold text-[var(--tx)] hover:text-[var(--rd)]"
              >
                Cancel search
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onScan}
                  className="vigil-press inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-full border-0 bg-[var(--pl)] px-[14px] py-[7px] text-[12.5px] font-semibold text-[var(--pr)] transition-opacity hover:opacity-90"
                >
                  <RefreshCw className="h-[13.5px] w-[13.5px]" />
                  Search now
                </button>
                <button
                  type="button"
                  onClick={onOpenSearch}
                  aria-label="Open full search page"
                  className="vigil-press inline-flex min-h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-full border border-[var(--bd)] bg-transparent text-[var(--tx)] transition-colors hover:bg-[var(--s2)]/60"
                >
                  <Search className="h-[13.5px] w-[13.5px]" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Desktop Profile Context Card */}
        <div className="vigil-card rounded-[22px] p-[18px]">
          <div className="flex items-baseline justify-between gap-[8px]">
            <span className="text-[14px] font-semibold text-[var(--tx)]">
              Profile context
            </span>
            <span className="tabular-nums text-[12.5px] font-semibold text-[var(--pr)]">
              {completion}%
            </span>
          </div>
          <div className="mt-[7px] mb-[9px] h-[5px] overflow-hidden rounded-full bg-[var(--s2)]">
            <div
              className="h-full rounded-full bg-[var(--pr)] transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ width: `${completion}%` }}
            />
          </div>
          <p className="m-0 mb-[7px] text-[12.5px] text-[var(--mu)]">
            {state.essays.length} essays · {state.referees.length} referees · {state.awards.length} awards
          </p>
          {profileGaps.length > 0 && (
            <p className="m-0 mb-[12px] text-[12px] leading-[1.45] text-[var(--mu)]">
              Add next: <span className="font-medium text-[var(--tx)]">{profileGaps.join(', ')}</span>
            </p>
          )}
          <button
            type="button"
            onClick={onOpenProfile}
            className="vigil-press min-h-[38px] w-full cursor-pointer rounded-full border border-[var(--bd)] bg-transparent px-[14px] py-[7px] text-[12.5px] font-semibold text-[var(--tx)] transition-colors hover:border-[var(--pr)]/40 hover:bg-[var(--s2)]/70"
          >
            Edit profile
          </button>
        </div>
      </aside>
    </div>
  );
}

interface MatchCardProps {
  item: Opportunity;
  state: VigilState;
  exiting: ExitingCard | null;
  onAction: (dir: 'left' | 'right', startX?: number, startRot?: number) => void;
}

function MatchCard({ item, state, exiting, onAction }: MatchCardProps) {
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [showAllReq, setShowAllReq] = useState(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    lockedAxis: 'x' | 'y' | null;
  } | null>(null);

  const days = daysUntil(item.deadline);
  const missing = missingRequirements(state, item);
  const isUrgent = days !== null && days >= 0 && days <= 14;
  const isStretch = item.tier === 'stretch';
  const reqs = item.req || [];
  const visibleReqs = showAllReq ? reqs : reqs.slice(0, 4);
  const hiddenReqCount = Math.max(0, reqs.length - visibleReqs.length);

  const kickerParts = [
    TIER_LABELS[item.tier] || 'Match',
    item.category,
    item.isOfficialSource ? 'Official' : item.isCustom ? 'Added link' : '',
  ].filter(Boolean);

  const matchScore = Math.max(0, Math.min(100, Number(item.match) || 0));
  const rotDeg = Math.max(-9, Math.min(9, dragX * 0.042));
  const swipeRatio = Math.min(1, Math.max(0, (Math.abs(dragX) - 20) / 76));
  const showSkipStamp = (dragX < -20 && !exiting) || exiting?.dir === 'left';
  const showPrepareStamp = (dragX > 20 && !exiting) || exiting?.dir === 'right';
  const skipOpacity = exiting?.dir === 'left' ? 0.95 : dragX < -20 ? swipeRatio : 0;
  const prepareOpacity = exiting?.dir === 'right' ? 0.95 : dragX > 20 ? swipeRatio : 0;

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (exiting) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, summary, input, select, textarea')) return;

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      lockedAxis: null,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;

    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;

    if (!d.lockedAxis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        d.lockedAxis = 'x';
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore pointer capture issues
        }
      } else {
        d.lockedAxis = 'y';
        return;
      }
    }

    if (d.lockedAxis === 'x') {
      setDragX(dx);
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;

    if (d.lockedAxis !== 'x') return;
    const dx = e.clientX - d.startX;
    const dt = Math.max(16, performance.now() - d.startTime);
    const velocity = Math.abs(dx) / dt;
    const commit = Math.abs(dx) >= 92 || (velocity > 0.55 && Math.abs(dx) >= 48);

    setDragging(false);
    if (commit) {
      const dir = dx < 0 ? 'left' : 'right';
      const r = Math.max(-9, Math.min(9, dx * 0.042));
      onAction(dir, dx, r);
    } else {
      setDragX(0);
    }
  };

  const cardStyle: React.CSSProperties = exiting
    ? ({
        '--swipe-x': `${exiting.startX}px`,
        '--swipe-r': `${exiting.startRot}deg`,
      } as React.CSSProperties)
    : dragging || dragX !== 0
      ? {
          transform: `translate3d(${dragX}px, 0, 0) rotate(${rotDeg}deg)`,
        }
      : {};

  const animClass = exiting
    ? exiting.dir === 'left'
      ? 'anim-card-exit-left'
      : 'anim-card-exit-right'
    : dragging
      ? ''
      : dragX === 0
        ? 'anim-card-spring-in vigil-swipe-return'
        : 'vigil-swipe-return';

  return (
    <article
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishPointer}
      onPointerCancel={finishPointer}
      style={cardStyle}
      className={`vigil-card relative z-10 touch-pan-y rounded-[22px] p-[16px] select-none sm:p-[20px] ${
        dragging ? 'cursor-grabbing shadow-md' : 'cursor-grab'
      } ${animClass}`}
    >
      {/* Subtle swipe direction stamps */}
      {showSkipStamp && (
        <span
          aria-hidden="true"
          style={{ opacity: skipOpacity }}
          className="pointer-events-none absolute top-[14px] right-[14px] z-20 rounded-full border border-[var(--rd)]/45 bg-[var(--s)]/95 px-[10px] py-[3px] text-[11.5px] font-bold tracking-[0.02em] text-[var(--rd)] shadow-xs"
        >
          Skip
        </span>
      )}
      {showPrepareStamp && (
        <span
          aria-hidden="true"
          style={{ opacity: prepareOpacity }}
          className="pointer-events-none absolute top-[14px] left-[14px] z-20 rounded-full border border-[var(--pr)]/45 bg-[var(--pl)]/95 px-[10px] py-[3px] text-[11.5px] font-bold tracking-[0.02em] text-[var(--pr)] shadow-xs"
        >
          Prepare
        </span>
      )}

      {/* Compact Header Kicker + Match Score */}
      <div className="flex items-start justify-between gap-[12px]">
        <p
          className={`m-0 pt-[1px] text-[12px] font-semibold leading-[1.35] ${
            isStretch ? 'text-[var(--stretch-tx)]' : 'text-[var(--pr)]'
          }`}
        >
          {kickerParts.join(' · ')}
        </p>
        <div className="font-display tabular-nums shrink-0 text-[20px] font-bold leading-none text-[var(--tx)]">
          {matchScore}%
        </div>
      </div>

      {/* Title & Source */}
      <h2 className="font-display mt-[7px] mb-[4px] line-clamp-2 text-[18px] font-bold leading-[1.22] tracking-[-0.02em] text-[var(--tx)] [overflow-wrap:anywhere] sm:text-[21px]">
        {item.title}
      </h2>
      <div className="flex flex-wrap items-center gap-x-[7px] gap-y-[2px] text-[13px] leading-[1.35] text-[var(--mu)]">
        <span className="[overflow-wrap:anywhere]">{item.provider}</span>
        {item.url && /^https?:\/\//i.test(item.url) && (
          <>
            <span aria-hidden="true">·</span>
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-[2px] font-medium text-[var(--pr)] no-underline hover:underline"
            >
              Official page
              <ArrowUpRight className="h-[13px] w-[13px]" />
            </a>
          </>
        )}
      </div>

      {/* Compact Hairline Key Facts Strip */}
      <div className="my-[12px] grid grid-cols-2 gap-x-[12px] gap-y-[9px] border-y border-[var(--bd)] py-[10px] sm:grid-cols-4">
        <div>
          <div className="text-[11px] text-[var(--mu)]">Value</div>
          <div className="mt-[1px] truncate text-[13px] font-semibold leading-[1.3] text-[var(--tx)]">
            {item.amount || 'See site'}
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[var(--mu)]">Deadline</div>
          <div
            className={`tabular-nums mt-[1px] text-[13px] font-semibold leading-[1.3] ${
              isUrgent ? 'text-[var(--rd)]' : 'text-[var(--tx)]'
            }`}
          >
            {days === null
              ? item.deadline || 'Check site'
              : days < 0
                ? 'Closed'
                : `${days}d left`}
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[var(--mu)]">Est. time</div>
          <div className="tabular-nums mt-[1px] text-[13px] font-semibold leading-[1.3] text-[var(--tx)]">
            {Number(item.minutes) || 15} min
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[var(--mu)]">Missing</div>
          <div
            className={`tabular-nums mt-[1px] text-[13px] font-semibold leading-[1.3] ${
              missing.length > 0 ? 'text-[var(--am)]' : 'text-[var(--pr)]'
            }`}
          >
            {missing.length ? `${missing.length} item${missing.length === 1 ? '' : 's'}` : 'Ready'}
          </div>
        </div>
      </div>

      {/* Concise Fit Reasons (max 2) */}
      {(item.fit || []).length > 0 && (
        <ul className="m-0 mb-[11px] flex max-w-[65ch] list-none flex-col gap-[6px] p-0">
          {item.fit.slice(0, 2).map((reason, idx) => (
            <li
              key={idx}
              style={{ '--stagger': idx } as React.CSSProperties}
              className="anim-stagger-item flex items-start gap-[8px] text-[13px] leading-[1.45] text-[var(--tx)] [overflow-wrap:anywhere]"
            >
              <Check
                aria-hidden="true"
                className="mt-[3px] h-[14px] w-[14px] shrink-0 text-[var(--pr)]"
                strokeWidth={2.4}
              />
              <span className="line-clamp-2">{reason}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Quiet Eligibility Note */}
      {item.watch && (
        <p
          className="m-0 mb-[11px] flex max-w-[65ch] items-start gap-[7px] rounded-[12px] border px-[11px] py-[8px] text-[12px] leading-[1.4] [overflow-wrap:anywhere]"
          style={{
            backgroundColor: 'var(--warn-bg)',
            borderColor: 'var(--warn-bd)',
            color: 'var(--warn-tx)',
          }}
        >
          <Info aria-hidden="true" className="mt-[1.5px] h-[13px] w-[13px] shrink-0" />
          <span className="line-clamp-2">{item.watch}</span>
        </p>
      )}

      {/* Compact Requirements Checklist */}
      {reqs.length > 0 && (
        <div className="border-t border-[var(--bd)] pt-[10px]">
          <div className="mb-[7px] flex items-center justify-between gap-[8px]">
            <span className="text-[11px] font-semibold text-[var(--mu)]">
              Requirements ({reqs.length})
            </span>
            {hiddenReqCount > 0 && (
              <button
                type="button"
                onClick={() => setShowAllReq(true)}
                className="inline-flex cursor-pointer items-center gap-[3px] border-0 bg-transparent p-0 text-[11.5px] font-semibold text-[var(--pr)] hover:underline"
              >
                +{hiddenReqCount} more
                <ChevronDown className="h-[12px] w-[12px]" />
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-x-[12px] gap-y-[5px] sm:grid-cols-2">
            {visibleReqs.map((req) => {
              const hasIt = hasRequirement(state, item, req.k);
              return (
                <div
                  key={req.k}
                  className={`flex items-start gap-[7px] text-[12.5px] leading-[1.35] ${
                    hasIt ? 'text-[var(--tx)]' : 'font-medium text-[var(--am)]'
                  }`}
                >
                  {hasIt ? (
                    <Check
                      aria-hidden="true"
                      className="mt-[2px] h-[13px] w-[13px] shrink-0 text-[var(--pr)]"
                      strokeWidth={2.5}
                    />
                  ) : (
                    <Circle
                      aria-hidden="true"
                      className="mt-[2.5px] h-[12px] w-[12px] shrink-0 text-[var(--am)]"
                      strokeWidth={2}
                    />
                  )}
                  <span className="line-clamp-1 [overflow-wrap:anywhere]">{req.l}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Primary compact actions */}
      <div className="mt-[15px] flex items-center gap-[8px]">
        <button
          type="button"
          onClick={() => onAction('left')}
          className="vigil-press h-[40px] shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-[var(--bd)] bg-transparent px-[20px] text-[13.5px] font-medium text-[var(--tx)] hover:bg-[var(--s2)]"
        >
          Skip
        </button>
        <button
          type="button"
          onClick={() => onAction('right')}
          className="group vigil-press inline-flex h-[40px] min-w-0 flex-1 cursor-pointer items-center justify-center gap-[6px] whitespace-nowrap rounded-full border-0 bg-[var(--pr)] px-[18px] text-[13.5px] font-semibold text-[var(--pt)] shadow-xs hover:opacity-92"
        >
          <span>Prepare</span>
          <ArrowRight
            aria-hidden="true"
            className="h-[14px] w-[14px] shrink-0 transition-transform duration-150 group-hover:translate-x-[2px]"
          />
        </button>
      </div>
    </article>
  );
}

interface CompactQueueCardProps {
  item: Opportunity;
  index: number;
  state: VigilState;
  exitingDir: 'left' | 'right' | null;
  onAction: (dir: 'left' | 'right') => void;
}

function CompactQueueCard({
  item,
  index,
  state,
  exitingDir,
  onAction,
}: CompactQueueCardProps) {
  const days = daysUntil(item.deadline);
  const missing = missingRequirements(state, item);
  const isUrgent = days !== null && days >= 0 && days <= 14;
  const isStretch = item.tier === 'stretch';
  const matchScore = Math.max(0, Math.min(100, Number(item.match) || 0));

  const kickerParts = [
    TIER_LABELS[item.tier] || 'Match',
    item.category,
    item.isOfficialSource ? 'Official' : item.isCustom ? 'Added link' : '',
  ].filter(Boolean);

  const animClass = exitingDir
    ? exitingDir === 'left'
      ? 'anim-list-exit-left'
      : 'anim-list-exit-right'
    : 'anim-stagger-item';

  return (
    <article
      style={{ '--stagger': index } as React.CSSProperties}
      className={`vigil-card rounded-[20px] p-[14px] sm:p-[16px] ${animClass}`}
    >
      <div className="flex items-start justify-between gap-[10px]">
        <div className="min-w-0 flex-1">
          <p
            className={`m-0 text-[11.5px] font-semibold leading-[1.3] ${
              isStretch ? 'text-[var(--stretch-tx)]' : 'text-[var(--pr)]'
            }`}
          >
            {kickerParts.join(' · ')}
          </p>
          <h3 className="font-display mt-[4px] mb-[2px] line-clamp-2 text-[16px] font-bold leading-[1.24] tracking-[-0.015em] text-[var(--tx)] [overflow-wrap:anywhere]">
            {item.title}
          </h3>
          <div className="flex flex-wrap items-center gap-x-[6px] gap-y-[1px] text-[12.5px] text-[var(--mu)]">
            <span className="truncate">{item.provider}</span>
            {item.url && /^https?:\/\//i.test(item.url) && (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-[2px] font-medium text-[var(--pr)] no-underline hover:underline"
                >
                  Official
                  <ArrowUpRight className="h-[12px] w-[12px]" />
                </a>
              </>
            )}
          </div>
        </div>
        <span className="font-display tabular-nums shrink-0 text-[18px] font-bold leading-none text-[var(--tx)]">
          {matchScore}%
        </span>
      </div>

      {/* Compact inline facts */}
      <div className="mt-[9px] flex flex-wrap items-center gap-x-[10px] gap-y-[3px] border-t border-[var(--bd)]/80 pt-[8px] text-[12px]">
        <span className="font-semibold text-[var(--tx)]">{item.amount || 'See site'}</span>
        <span aria-hidden="true" className="text-[var(--bd)]">·</span>
        <span className={`tabular-nums font-semibold ${isUrgent ? 'text-[var(--rd)]' : 'text-[var(--tx)]'}`}>
          {days === null ? item.deadline || 'Check site' : days < 0 ? 'Closed' : `${days}d left`}
        </span>
        <span aria-hidden="true" className="text-[var(--bd)]">·</span>
        <span className="tabular-nums text-[var(--mu)]">{Number(item.minutes) || 15} min</span>
        <span aria-hidden="true" className="text-[var(--bd)]">·</span>
        <span className={`tabular-nums font-medium ${missing.length > 0 ? 'text-[var(--am)]' : 'text-[var(--pr)]'}`}>
          {missing.length ? `${missing.length} missing` : 'Ready'}
        </span>
      </div>

      {item.watch && (
        <p className="m-0 mt-[6px] truncate text-[11.5px] text-[var(--warn-tx)]">
          {item.watch}
        </p>
      )}

      <div className="mt-[10px] flex items-center gap-[8px]">
        <button
          type="button"
          onClick={() => onAction('left')}
          className="vigil-press h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-[var(--bd)] bg-transparent px-[16px] text-[12.5px] font-medium text-[var(--tx)] hover:bg-[var(--s2)]"
        >
          Skip
        </button>
        <button
          type="button"
          onClick={() => onAction('right')}
          className="group vigil-press inline-flex h-[34px] min-w-0 flex-1 cursor-pointer items-center justify-center gap-[5px] whitespace-nowrap rounded-full border-0 bg-[var(--pr)] px-[16px] text-[12.5px] font-semibold text-[var(--pt)] shadow-xs hover:opacity-92"
        >
          <span>Prepare</span>
          <ArrowRight
            aria-hidden="true"
            className="h-[13px] w-[13px] shrink-0 transition-transform duration-150 group-hover:translate-x-[2px]"
          />
        </button>
      </div>
    </article>
  );
}
