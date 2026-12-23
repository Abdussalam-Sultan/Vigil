import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Circle,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { TIER_LABELS } from '../../constants/vigil';
import type { Opportunity, VigilState } from '../../types/vigil';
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

interface TodayViewProps {
  state: VigilState;
  busy: boolean;
  scanMessage?: string;
  onSkip: (item: Opportunity) => void;
  onApply: (item: Opportunity) => void;
  onScan: () => void;
  onCancelScan: () => void;
  onOpenSearch: () => void;
  onOpenProfile: () => void;
  onOpenQueue: () => void;
  onOpenAddUrl: () => void;
  onBringToFront: (id: string) => void;
}

type QueueDeadlineFilter = 'all' | 'soon' | 'open';

export function TodayView({
  state,
  busy,
  scanMessage,
  onSkip,
  onApply,
  onScan,
  onCancelScan,
  onOpenSearch,
  onOpenProfile,
  onOpenQueue,
  onOpenAddUrl,
  onBringToFront,
}: TodayViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [deadlineFilter, setDeadlineFilter] = useState<QueueDeadlineFilter>('all');
  const [minFitFilter, setMinFitFilter] = useState<number>(0);
  const [filtersOpen, setFiltersOpen] = useState(false);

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
  const completion = profileCompletion(state);
  const profileGaps = missingProfileHighlights(state).slice(0, 3);
  const greeting = greetingForHour(state.p.name);
  const dateLabel = new Date().toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_328px] lg:items-start lg:gap-[28px]">
      {/* Main Focus Column */}
      <div className="min-w-0">
        {/* Clean, airy typographic hero: date + icon actions above, full-width single-line greeting below */}
        <section className="mb-[18px]">
          <div className="mb-[6px] flex items-center justify-between gap-[12px]">
            <p className="m-0 min-w-0 truncate text-[13px] font-medium text-[var(--mu)]">
              {dateLabel}
            </p>

            <div className="flex items-center gap-[8px] shrink-0">
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Search opportunities"
                title="Search"
                className="vigil-press flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full border border-[var(--bd)]/90 bg-[var(--s)] text-[var(--tx)] hover:border-[var(--pr)]/55 hover:text-[var(--pr)]"
              >
                <Search className="h-[17px] w-[17px]" strokeWidth={2} />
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
                  className={`vigil-press relative flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full border ${
                    filtersOpen || hasActiveFilters
                      ? 'border-[var(--pr)] bg-[var(--pl)]/75 text-[var(--pr)]'
                      : 'border-[var(--bd)]/90 bg-[var(--s)] text-[var(--tx)] hover:border-[var(--pr)]/55 hover:text-[var(--pr)]'
                  }`}
                >
                  <SlidersHorizontal className="h-[17px] w-[17px]" strokeWidth={2} />
                  {hasActiveFilters && (
                    <span
                      aria-hidden="true"
                      className="anim-pop absolute top-[5px] right-[5px] h-[7px] w-[7px] rounded-full bg-[var(--pr)]"
                    />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onOpenAddUrl}
                aria-label="Add opportunity from link"
                title="Add link"
                className="vigil-press flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full border-0 bg-[var(--pr)] text-[var(--pt)] hover:opacity-92 lg:hidden"
              >
                <Plus className="h-[19px] w-[19px]" strokeWidth={2.25} />
              </button>
            </div>
          </div>

          <h1 className="font-display m-0 overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(21px,6vw,34px)] font-bold leading-[1.12] tracking-[-0.028em] text-[var(--tx)]">
            {greeting}
          </h1>

          {/* Active live search strip with Cancel */}
          {busy && (
            <div className="vigil-card anim-panel-in mt-[12px] flex items-center justify-between gap-[10px] rounded-[14px] px-[14px] py-[10px]">
              <div className="flex min-w-0 items-center gap-[10px]">
                <Loader2 className="h-[16px] w-[16px] shrink-0 animate-spin text-[var(--pr)]" />
                <span className="truncate text-[13.5px] font-medium text-[var(--tx)]">
                  {scanMessage || 'Searching the web for fresh matches…'}
                </span>
              </div>
              <button
                type="button"
                onClick={onCancelScan}
                className="vigil-press min-h-[34px] cursor-pointer rounded-[9px] border-0 bg-[var(--s2)] px-[12px] text-[12.5px] font-semibold text-[var(--tx)] whitespace-nowrap shrink-0 hover:text-[var(--rd)]"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Collapsible Queue Filter Panel */}
          {filtersOpen && allWaiting.length > 0 && (
            <div className="vigil-card anim-panel-in mt-[12px] rounded-[14px] p-[14px]">
              <div className="mb-[10px] flex items-center justify-between gap-[8px]">
                <span className="text-[12.5px] font-semibold text-[var(--tx)]">
                  Filter waiting queue
                </span>
                <div className="flex items-center gap-[8px]">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-semibold text-[var(--pr)] hover:underline"
                    >
                      Clear all
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(false)}
                    aria-label="Close filters"
                    className="flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full border-0 bg-[var(--bg)] text-[var(--mu)] hover:text-[var(--tx)]"
                  >
                    <X className="h-[14px] w-[14px]" />
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-[10px]">
                {availableCategories.length > 1 && (
                  <div className="no-scrollbar flex gap-[6px] overflow-x-auto pb-[2px]">
                    {['all', ...availableCategories].map((cat) => {
                      const active = categoryFilter === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategoryFilter(cat)}
                          className={`min-h-[34px] cursor-pointer whitespace-nowrap shrink-0 rounded-[9px] border px-[10px] py-[4px] text-[12.5px] font-medium transition-colors ${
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
                        className={`min-h-[34px] cursor-pointer whitespace-nowrap shrink-0 rounded-[9px] border px-[10px] py-[4px] text-[12.5px] font-medium transition-colors ${
                          active
                            ? 'border-[var(--pr)] bg-[var(--pl)] text-[var(--pr)] font-semibold'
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
                    className="w-[120px] shrink-0"
                  />
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Main Match Card / Empty / Filtered-Out State */}
        {allWaiting.length === 0 ? (
          <div className="vigil-card anim-card-swap rounded-[16px] px-[24px] py-[44px] text-center">
            <h2 className="font-display mb-[6px] text-[22px] font-bold text-[var(--tx)]">
              {busy ? 'Looking for matches…' : 'You’re all caught up'}
            </h2>
            <p className="m-0 mx-auto max-w-[320px] text-[14.5px] leading-[1.55] text-[var(--mu)]">
              {busy
                ? 'Searching across the web for opportunities that fit your profile.'
                : `Next automatic check is set for ${state.time}. Run a search now or paste any official link.`}
            </p>
            <div className="mt-[22px] flex flex-col gap-[10px] sm:mx-auto sm:max-w-[360px] sm:flex-row">
              {busy ? (
                <button
                  type="button"
                  onClick={onCancelScan}
                  className="min-h-[48px] flex-1 cursor-pointer rounded-[13px] border border-[var(--bd)] bg-[var(--s2)] px-[18px] py-[12px] text-[14.5px] font-semibold text-[var(--tx)] transition-colors hover:text-[var(--rd)]"
                >
                  Cancel search
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onScan}
                  className="inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-[8px] rounded-[13px] border-0 bg-[var(--pr)] px-[18px] py-[12px] text-[14.5px] font-semibold text-[var(--pt)] transition-opacity hover:opacity-92 active:scale-[0.98]"
                >
                  <RefreshCw className="h-[15px] w-[15px]" />
                  Find new matches
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAddUrl}
                className="min-h-[48px] flex-1 cursor-pointer rounded-[13px] border border-[var(--bd)] bg-[var(--s)] px-[18px] py-[12px] text-[14.5px] font-semibold text-[var(--tx)] transition-colors hover:bg-[var(--s2)] active:scale-[0.98]"
              >
                Paste a link
              </button>
            </div>
          </div>
        ) : !current ? (
          <div className="vigil-card anim-card-swap rounded-[16px] px-[24px] py-[40px] text-center">
            <h2 className="font-display mb-[6px] text-[20px] font-bold text-[var(--tx)]">
              No waiting matches fit these filters
            </h2>
            <p className="m-0 mb-[18px] text-[14px] text-[var(--mu)]">
              You still have {allWaiting.length} waiting item{allWaiting.length === 1 ? '' : 's'} in your queue.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="min-h-[44px] cursor-pointer rounded-[12px] border-0 bg-[var(--pr)] px-[18px] py-[10px] text-[14px] font-semibold text-[var(--pt)]"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <MatchCard
            key={current.id}
            item={current}
            state={state}
            waitingAfter={upNext.length}
            busy={busy}
            onSkip={onSkip}
            onApply={onApply}
            onScan={onScan}
            onCancelScan={onCancelScan}
            onOpenQueue={onOpenQueue}
          />
        )}

        {/* Calm Mobile Profile Completion Card */}
        {completion < 85 && (
          <button
            type="button"
            onClick={onOpenProfile}
            className="vigil-card vigil-press mt-[14px] flex w-full cursor-pointer items-center gap-[14px] rounded-[14px] px-[16px] py-[14px] text-left hover:border-[var(--bd-strong)] lg:hidden"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-[8px]">
                <span className="text-[14px] font-semibold text-[var(--tx)]">
                  Strengthen your profile
                </span>
                <span className="tabular-nums text-[12.5px] font-semibold text-[var(--pr)]">
                  {completion}%
                </span>
              </div>
              <div className="mt-[6px] h-[5px] overflow-hidden rounded-full bg-[var(--bd)]">
                <div
                  className="h-full rounded-full bg-[var(--pr)] transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  style={{ width: `${completion}%` }}
                />
              </div>
              {profileGaps.length > 0 && (
                <p className="m-0 mt-[6px] truncate text-[12px] text-[var(--mu)]">
                  Missing: {profileGaps.join(', ')}
                </p>
              )}
            </div>
            <span className="shrink-0 text-[13px] font-semibold text-[var(--pr)]">
              Update
            </span>
          </button>
        )}
      </div>

      {/* Desktop Companion Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:gap-[16px]">
        <div className="vigil-card rounded-[14px] p-[18px]">
          <div className="mb-[12px] flex items-baseline justify-between gap-[8px]">
            <h3 className="font-display text-[16px] font-bold text-[var(--tx)]">
              Up next
            </h3>
            <span className="tabular-nums text-[12.5px] text-[var(--mu)]">
              {upNext.length} more
            </span>
          </div>

          {upNext.length === 0 ? (
            <p className="m-0 text-[13.5px] leading-[1.5] text-[var(--mu)]">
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
                    className="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-[10px] border-0 bg-transparent px-[2px] py-[11px] text-left transition-colors hover:text-[var(--pr)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-semibold text-[var(--tx)]">
                        {item.title}
                      </div>
                      <div className="mt-[2px] truncate text-[12.5px] text-[var(--mu)]">
                        {item.provider}
                        {d !== null && d >= 0 ? ` · ${d}d left` : ''}
                      </div>
                    </div>
                    <span className="tabular-nums shrink-0 text-[13.5px] font-semibold text-[var(--pr)]">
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
              className="mt-[8px] min-h-[36px] w-full cursor-pointer border-0 bg-transparent text-center text-[13px] font-semibold text-[var(--pr)] hover:underline"
            >
              View all {upNext.length} waiting
            </button>
          )}

          <div className="mt-[14px] flex gap-[8px]">
            {busy ? (
              <button
                type="button"
                onClick={onCancelScan}
                className="min-h-[42px] w-full cursor-pointer rounded-[11px] border border-[var(--bd)] bg-[var(--s2)] px-[12px] py-[8px] text-[13px] font-semibold text-[var(--tx)] hover:text-[var(--rd)]"
              >
                Cancel search
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onScan}
                  className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-[11px] border-0 bg-[var(--s2)] px-[12px] py-[8px] text-[13px] font-semibold text-[var(--tx)] transition-opacity hover:opacity-90 active:scale-[0.98]"
                >
                  <RefreshCw className="h-[14px] w-[14px]" />
                  Search now
                </button>
                <button
                  type="button"
                  onClick={onOpenSearch}
                  aria-label="Open full search page"
                  className="inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-[11px] border border-[var(--bd)] bg-transparent px-[12px] py-[8px] text-[13px] font-semibold text-[var(--tx)] transition-colors hover:bg-[var(--s2)]/60"
                >
                  <Search className="h-[14px] w-[14px]" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Desktop Profile Context Card */}
        <div className="vigil-card rounded-[14px] p-[18px]">
          <div className="flex items-baseline justify-between gap-[8px]">
            <span className="text-[14.5px] font-semibold text-[var(--tx)]">
              Profile context
            </span>
            <span className="tabular-nums text-[13px] font-semibold text-[var(--pr)]">
              {completion}%
            </span>
          </div>
          <div className="mt-[8px] mb-[10px] h-[5px] overflow-hidden rounded-full bg-[var(--bd)]">
            <div
              className="h-full rounded-full bg-[var(--pr)] transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ width: `${completion}%` }}
            />
          </div>
          <p className="m-0 mb-[8px] text-[13px] text-[var(--mu)]">
            {state.essays.length} essays · {state.referees.length} referees · {state.awards.length} awards
          </p>
          {profileGaps.length > 0 && (
            <p className="m-0 mb-[14px] text-[12.5px] leading-[1.45] text-[var(--mu)]">
              Add next: <span className="font-medium text-[var(--tx)]">{profileGaps.join(', ')}</span>
            </p>
          )}
          <button
            type="button"
            onClick={onOpenProfile}
            className="min-h-[40px] w-full cursor-pointer rounded-[11px] border border-[var(--bd)] bg-transparent px-[12px] py-[8px] text-[13px] font-semibold text-[var(--tx)] transition-colors hover:bg-[var(--s2)]/70"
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
  waitingAfter: number;
  busy: boolean;
  onSkip: (item: Opportunity) => void;
  onApply: (item: Opportunity) => void;
  onScan: () => void;
  onCancelScan: () => void;
  onOpenQueue: () => void;
}

function MatchCard({
  item,
  state,
  waitingAfter,
  busy,
  onSkip,
  onApply,
  onScan,
  onCancelScan,
  onOpenQueue,
}: MatchCardProps) {
  const days = daysUntil(item.deadline);
  const missing = missingRequirements(state, item);
  const isUrgent = days !== null && days >= 0 && days <= 14;
  const isStretch = item.tier === 'stretch';

  const kickerParts = [
    TIER_LABELS[item.tier] || 'Match',
    item.category,
    item.isOfficialSource ? 'Official' : item.isCustom ? 'Added link' : '',
  ].filter(Boolean);

  const matchScore = Math.max(0, Math.min(100, Number(item.match) || 0));

  return (
    <>
      <article className="vigil-card anim-card-swap relative mb-[14px] overflow-hidden rounded-[16px] p-[22px] sm:p-[26px]">
        {/* Subtle top accent hairline */}
        <div
          aria-hidden="true"
          className="absolute top-0 right-0 left-0 h-[2px]"
          style={{
            background: isStretch
              ? 'linear-gradient(90deg, var(--am), transparent 85%)'
              : 'linear-gradient(90deg, var(--pr), var(--h2) 60%, transparent)',
          }}
        />

        {/* Unboxed Header Kicker + Match Score */}
        <div className="flex items-start justify-between gap-[14px]">
          <p
            className={`m-0 pt-[3px] text-[13px] font-semibold leading-[1.35] ${
              isStretch ? 'text-[var(--stretch-tx)]' : 'text-[var(--pr)]'
            }`}
          >
            {kickerParts.join(' · ')}
          </p>
          <div className="font-display tabular-nums shrink-0 text-[30px] font-bold leading-none text-[var(--tx)]">
            {matchScore}
            <span className="ml-[2px] text-[13px] font-medium text-[var(--mu)]">% fit</span>
          </div>
        </div>

        {/* Crisp Animated Fit Meter */}
        <div
          aria-hidden="true"
          className="mt-[10px] h-[3px] w-full overflow-hidden rounded-full bg-[var(--s2)]"
        >
          <div
            className="anim-bar-fill h-full rounded-full"
            style={{
              width: `${matchScore}%`,
              backgroundColor: isStretch ? 'var(--am)' : 'var(--pr)',
            }}
          />
        </div>

        {/* Title & Source */}
        <h2 className="font-display mt-[12px] mb-[6px] text-[24px] font-bold leading-[1.16] tracking-[-0.02em] text-[var(--tx)] sm:text-[28px]">
          {item.title}
        </h2>
        <div className="flex flex-wrap items-center gap-x-[8px] gap-y-[2px] text-[14.5px] text-[var(--mu)]">
          <span>{item.provider}</span>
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
                <ArrowUpRight className="h-[14px] w-[14px]" />
              </a>
            </>
          )}
        </div>

        {/* Clean Hairline Key Facts Strip (no nested grey boxes) */}
        <div className="my-[22px] grid grid-cols-2 gap-x-[16px] gap-y-[14px] border-y border-[var(--bd)] py-[16px] sm:grid-cols-4">
          <div>
            <div className="text-[12px] text-[var(--mu)]">Value</div>
            <div className="mt-[2px] text-[14.5px] font-semibold text-[var(--tx)]">
              {item.amount || 'See site'}
            </div>
          </div>

          <div>
            <div className="text-[12px] text-[var(--mu)]">Deadline</div>
            <div
              className={`tabular-nums mt-[2px] text-[14.5px] font-semibold ${
                isUrgent ? 'text-[var(--rd)]' : 'text-[var(--tx)]'
              }`}
            >
              {days === null
                ? item.deadline || 'Check site'
                : days < 0
                  ? 'Closed'
                  : `${days} days left`}
            </div>
          </div>

          <div>
            <div className="text-[12px] text-[var(--mu)]">Est. time</div>
            <div className="tabular-nums mt-[2px] text-[14.5px] font-semibold text-[var(--tx)]">
              {Number(item.minutes) || 15} min
            </div>
          </div>

          <div>
            <div className="text-[12px] text-[var(--mu)]">Missing</div>
            <div
              className={`tabular-nums mt-[2px] text-[14.5px] font-semibold ${
                missing.length > 0 ? 'text-[var(--am)]' : 'text-[var(--pr)]'
              }`}
            >
              {missing.length ? `${missing.length} item${missing.length === 1 ? '' : 's'}` : 'Ready'}
            </div>
          </div>
        </div>

        {/* Fit Reasons */}
        {(item.fit || []).length > 0 && (
          <ul className="m-0 mb-[16px] flex list-none flex-col gap-[9px] p-0">
            {item.fit.slice(0, 3).map((reason, idx) => (
              <li
                key={idx}
                style={{ '--stagger': idx } as React.CSSProperties}
                className="anim-stagger-item flex items-start gap-[10px] text-[14.5px] leading-[1.48] text-[var(--tx)]"
              >
                <Check
                  aria-hidden="true"
                  className="mt-[3px] h-[16px] w-[16px] shrink-0 text-[var(--pr)]"
                  strokeWidth={2.4}
                />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        )}

        {/* Quiet Eligibility Note */}
        {item.watch && (
          <p
            className="m-0 mb-[16px] flex items-start gap-[8px] rounded-[12px] px-[13px] py-[10px] text-[13.5px] leading-[1.45]"
            style={{
              backgroundColor: 'var(--warn-bg)',
              color: 'var(--warn-tx)',
            }}
          >
            <Info aria-hidden="true" className="mt-[2px] h-[15px] w-[15px] shrink-0 opacity-85" />
            <span>{item.watch}</span>
          </p>
        )}

        {/* Clean Unboxed Requirements Checklist */}
        {(item.req || []).length > 0 && (
          <div className="border-t border-[var(--bd)] pt-[14px]">
            <div className="mb-[9px] text-[12.5px] font-semibold text-[var(--mu)]">
              Requirements
            </div>
            <div className="grid grid-cols-1 gap-[7px] sm:grid-cols-2">
              {item.req.map((req) => {
                const hasIt = hasRequirement(state, item, req.k);
                return (
                  <div
                    key={req.k}
                    className={`flex items-center gap-[8px] text-[13.5px] ${
                      hasIt ? 'text-[var(--tx)]' : 'font-medium text-[var(--am)]'
                    }`}
                  >
                    {hasIt ? (
                      <Check
                        aria-hidden="true"
                        className="h-[14px] w-[14px] shrink-0 text-[var(--pr)]"
                        strokeWidth={2.5}
                      />
                    ) : (
                      <Circle
                        aria-hidden="true"
                        className="h-[13px] w-[13px] shrink-0 text-[var(--am)]"
                        strokeWidth={2}
                      />
                    )}
                    <span className="truncate">{req.l}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Decisive Thumb Actions */}
        <div className="mt-[24px] flex gap-[10px]">
          <button
            type="button"
            onClick={() => onSkip(item)}
            className="vigil-press min-h-[50px] flex-1 cursor-pointer rounded-[13px] border border-[var(--bd)] bg-transparent px-[16px] py-[12px] text-[15px] font-semibold text-[var(--tx)] hover:bg-[var(--s2)]"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={() => onApply(item)}
            className="group vigil-press inline-flex min-h-[50px] flex-[2] cursor-pointer items-center justify-center gap-[6px] rounded-[13px] border-0 bg-[var(--pr)] px-[16px] py-[12px] text-[15px] font-semibold text-[var(--pt)] hover:opacity-92"
          >
            <span>Prepare application</span>
            <ArrowRight
              aria-hidden="true"
              className="h-[16px] w-[16px] transition-transform duration-150 group-hover:translate-x-[2px]"
            />
          </button>
        </div>
      </article>

      {/* Secondary Queue Controls */}
      <div className="flex flex-wrap items-center justify-center gap-[8px]">
        {waitingAfter > 0 && (
          <button
            type="button"
            onClick={onOpenQueue}
            className="tabular-nums min-h-[42px] cursor-pointer rounded-[11px] border-0 bg-transparent px-[12px] py-[8px] text-[13.5px] font-semibold text-[var(--pr)] transition-colors hover:bg-[var(--pl)]/50 lg:hidden"
          >
            {waitingAfter} more waiting
          </button>
        )}
        {busy ? (
          <button
            type="button"
            onClick={onCancelScan}
            className="min-h-[42px] cursor-pointer rounded-[11px] border-0 bg-transparent px-[12px] py-[8px] text-[13.5px] font-semibold text-[var(--mu)] transition-colors hover:text-[var(--rd)]"
          >
            Cancel search
          </button>
        ) : (
          <button
            type="button"
            onClick={onScan}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-[6px] rounded-[11px] border-0 bg-transparent px-[12px] py-[8px] text-[13.5px] font-medium text-[var(--mu)] transition-colors hover:bg-[var(--s2)]/70 hover:text-[var(--tx)] lg:hidden"
          >
            <RefreshCw className="h-[14px] w-[14px]" />
            Refresh queue
          </button>
        )}
      </div>
    </>
  );
}
