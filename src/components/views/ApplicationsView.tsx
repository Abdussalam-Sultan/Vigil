import { useMemo, useState, type CSSProperties } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock,
  Inbox,
  LayoutList,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  APPLICATION_DEADLINE_FILTERS,
  APPLICATION_SORTS,
  STATUS_LABELS,
} from '../../constants/vigil';
import type {
  ApplicationSort,
  AutomationJobSummary,
  Opportunity,
  OpportunityStatus,
} from '../../types/vigil';
import { daysUntil } from '../../utils/vigil';
import { ClearableInput } from '../ui/ClearableInput';
import { CustomSelect } from '../ui/CustomSelect';

interface ApplicationsViewProps {
  items: Opportunity[];
  automationJobs?: AutomationJobSummary[];
  onOpen: (item: Opportunity) => void;
  onOpenAddUrl: () => void;
}

type DeadlineFilterKey = 'all' | 'soon' | 'open' | 'rolling' | 'closed';
type AppsViewMode = 'groups' | 'timeline';

const APPS_VIEW_MODE_KEY = 'vigil_apps_view_mode';

function readStoredAppsViewMode(): AppsViewMode {
  try {
    return window.localStorage.getItem(APPS_VIEW_MODE_KEY) === 'timeline'
      ? 'timeline'
      : 'groups';
  } catch {
    return 'groups';
  }
}

interface SectionDef {
  key: OpportunityStatus;
  title: string;
  Icon: typeof AlertCircle;
  tone: string;
  filter: (item: Opportunity) => boolean;
}

const SECTIONS: SectionDef[] = [
  {
    key: 'need',
    title: 'Needs you',
    Icon: AlertCircle,
    tone: 'text-[var(--am)]',
    filter: (i) => i.st === 'need',
  },
  {
    key: 'ready',
    title: 'Ready to submit',
    Icon: CheckCircle2,
    tone: 'text-[var(--pr)]',
    filter: (i) => i.st === 'ready' || i.st === 'busy',
  },
  {
    key: 'done',
    title: 'Submitted',
    Icon: Archive,
    tone: 'text-[var(--mu)]',
    filter: (i) => i.st === 'done',
  },
  {
    key: 'new',
    title: 'Waiting',
    Icon: Inbox,
    tone: 'text-[var(--mu)]',
    filter: (i) => i.st === 'new',
  },
  {
    key: 'skip',
    title: 'Skipped',
    Icon: Clock,
    tone: 'text-[var(--mu)]',
    filter: (i) => i.st === 'skip',
  },
];

const FIT_OPTIONS = [
  { value: 0, label: 'Any score' },
  { value: 65, label: '65%+ fit' },
  { value: 75, label: '75%+ fit' },
  { value: 85, label: '85%+ fit' },
  { value: 90, label: '90%+ fit' },
];

function normalizeCategory(raw?: string): string {
  return (raw || '').trim();
}

function matchesDeadlineFilter(item: Opportunity, filter: DeadlineFilterKey): boolean {
  if (filter === 'all') return true;
  const d = daysUntil(item.deadline);
  if (filter === 'soon') return d !== null && d >= 0 && d <= 14;
  if (filter === 'open') return d !== null && d >= 0;
  if (filter === 'rolling') return d === null;
  if (filter === 'closed') return d !== null && d < 0;
  return true;
}

function matchesQuery(item: Opportunity, rawQuery: string): boolean {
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

function compareDeadlines(a: Opportunity, b: Opportunity): number {
  const da = daysUntil(a.deadline);
  const db = daysUntil(b.deadline);
  const rank = (d: number | null) => (d !== null && d >= 0 ? 0 : d === null ? 1 : 2);
  const ra = rank(da);
  const rb = rank(db);
  if (ra !== rb) return ra - rb;
  if (ra === 0) return (da as number) - (db as number);
  if (ra === 2) return (db as number) - (da as number);
  return (Number(b.match) || 0) - (Number(a.match) || 0);
}

export function ApplicationsView({
  items,
  automationJobs = [],
  onOpen,
  onOpenAddUrl,
}: ApplicationsViewProps) {
  const [activeSection, setActiveSection] = useState<OpportunityStatus | null>(null);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [deadlineFilter, setDeadlineFilter] = useState<DeadlineFilterKey>('all');
  const [minFit, setMinFit] = useState<number>(0);
  const [sortBy, setSortBy] = useState<ApplicationSort>('deadline');
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [appsViewMode, setAppsViewMode] = useState<AppsViewMode>(readStoredAppsViewMode);

  const updateAppsViewMode = (mode: AppsViewMode) => {
    setAppsViewMode(mode);
    try {
      window.localStorage.setItem(APPS_VIEW_MODE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  const jobsByOppId = useMemo(() => {
    const map = new Map<string, AutomationJobSummary>();
    for (const job of automationJobs) {
      if (job.status === 'cancelled') continue;
      if (!map.has(job.opportunityId)) map.set(job.opportunityId, job);
    }
    return map;
  }, [automationJobs]);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    for (const item of items) {
      const cat = normalizeCategory(item.category);
      if (cat) seen.add(cat);
    }
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const categoryOptions = useMemo(
    () => [
      { value: 'all', label: 'All categories' },
      ...categories.map((cat) => ({ value: cat, label: cat })),
    ],
    [categories]
  );

  const deadlineOptions = useMemo(
    () => APPLICATION_DEADLINE_FILTERS.map((opt) => ({ value: opt.key, label: opt.label })),
    []
  );

  const sortOptions = useMemo(
    () => APPLICATION_SORTS.map((opt) => ({ value: opt.key, label: opt.label })),
    []
  );

  const baseMatched = useMemo(() => {
    return items.filter((item) => {
      if (!matchesQuery(item, query)) return false;
      if (
        categoryFilter !== 'all' &&
        normalizeCategory(item.category).toLowerCase() !== categoryFilter.toLowerCase()
      ) {
        return false;
      }
      if (!matchesDeadlineFilter(item, deadlineFilter)) return false;
      if (minFit > 0 && (Number(item.match) || 0) < minFit) return false;
      return true;
    });
  }, [items, query, categoryFilter, deadlineFilter, minFit]);

  const sortList = (list: Opportunity[]) => {
    const copy = [...list];
    if (sortBy === 'match') {
      return copy.sort((a, b) => {
        const diff = (Number(b.match) || 0) - (Number(a.match) || 0);
        return diff !== 0 ? diff : compareDeadlines(a, b);
      });
    }
    if (sortBy === 'recent') {
      return copy.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }
    return copy.sort(compareDeadlines);
  };

  const activeAdvancedCount =
    (categoryFilter !== 'all' ? 1 : 0) +
    (deadlineFilter !== 'all' ? 1 : 0) +
    (minFit > 0 ? 1 : 0);
  const isFiltering = query.trim().length > 0 || activeAdvancedCount > 0;

  const clearAllFilters = () => {
    setQuery('');
    setCategoryFilter('all');
    setDeadlineFilter('all');
    setMinFit(0);
  };

  const sectionSummaries = useMemo(() => {
    return SECTIONS.map((sec) => {
      const list = sortList(baseMatched.filter(sec.filter));
      const dueSoon = list.filter((item) => {
        const d = daysUntil(item.deadline);
        return d !== null && d >= 0 && d <= 14;
      }).length;
      return { ...sec, list, dueSoon };
    }).filter((sec) => sec.list.length > 0);
  }, [baseMatched, sortBy]);

  const timelineBuckets = useMemo(() => {
    const active = baseMatched.filter((i) => i.st !== 'skip');
    const due7: Opportunity[] = [];
    const due30: Opportunity[] = [];
    const later: Opportunity[] = [];
    const pastOrDone: Opportunity[] = [];

    for (const item of active) {
      if (item.st === 'done') {
        pastOrDone.push(item);
        continue;
      }
      const d = daysUntil(item.deadline);
      if (d !== null && d < 0) {
        pastOrDone.push(item);
      } else if (d !== null && d <= 7) {
        due7.push(item);
      } else if (d !== null && d <= 30) {
        due30.push(item);
      } else {
        later.push(item);
      }
    }

    const byDateAsc = (a: Opportunity, b: Opportunity) => {
      const da = daysUntil(a.deadline);
      const db = daysUntil(b.deadline);
      if (da !== null && db !== null) return da - db;
      if (da !== null) return -1;
      if (db !== null) return 1;
      return (b.match || 0) - (a.match || 0);
    };

    return [
      { key: 'due7', label: 'Due within 7 days', tone: 'text-[var(--rd)]', list: due7.sort(byDateAsc) },
      { key: 'due30', label: 'Due in 8–30 days', tone: 'text-[var(--am)]', list: due30.sort(byDateAsc) },
      { key: 'later', label: 'Later & rolling', tone: 'text-[var(--tx)]', list: later.sort(byDateAsc) },
      { key: 'done', label: 'Submitted & past', tone: 'text-[var(--mu)]', list: pastOrDone },
    ].filter((b) => b.list.length > 0);
  }, [baseMatched]);

  const currentSectionDef = activeSection
    ? SECTIONS.find((s) => s.key === activeSection) || null
    : null;

  const currentSectionItems = useMemo(() => {
    if (!currentSectionDef) return [];
    return sortList(baseMatched.filter(currentSectionDef.filter));
  }, [baseMatched, currentSectionDef, sortBy]);

  const renderToolbar = () => (
    <div className="mb-[16px]">
      <div className="flex flex-col gap-[8px] sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <ClearableInput
            value={query}
            onChange={setQuery}
            placeholder="Search applications…"
            ariaLabel="Search applications"
          />
        </div>
        <div className="flex items-center gap-[8px] sm:shrink-0">
          <button
            type="button"
            onClick={() => setShowMoreFilters((v) => !v)}
            aria-expanded={showMoreFilters}
            className={`vigil-press inline-flex min-h-[46px] cursor-pointer items-center gap-[6px] rounded-full border px-[16px] text-[13.5px] font-medium whitespace-nowrap shrink-0 ${
              showMoreFilters || activeAdvancedCount > 0
                ? 'border-[var(--pr)]/40 bg-[var(--pl)] text-[var(--pr)]'
                : 'border-[var(--bd)] bg-[var(--s)] text-[var(--tx)] hover:border-[var(--pr)]/45'
            }`}
          >
            <SlidersHorizontal className="h-[15px] w-[15px]" />
            <span>Filters</span>
            {activeAdvancedCount > 0 && (
              <span className="tabular-nums text-[12px]">({activeAdvancedCount})</span>
            )}
          </button>
          <CustomSelect
            value={sortBy}
            onChange={setSortBy}
            options={sortOptions}
            ariaLabel="Sort applications"
            align="right"
            className="min-w-0 flex-1 sm:w-[164px] sm:flex-none"
          />
        </div>
      </div>

      {showMoreFilters && (
        <div className="vigil-card anim-panel-in mt-[10px] rounded-[22px] p-[16px]">
          <div className="mb-[12px] flex items-center justify-between gap-[8px]">
            <span className="text-[12.5px] font-semibold text-[var(--tx)]">
              Filters
            </span>
            <div className="flex items-center gap-[10px]">
              {isFiltering && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--pr)] hover:underline"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowMoreFilters(false)}
                aria-label="Close filters"
                className="flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-[7px] border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]"
              >
                <X className="h-[14px] w-[14px]" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-3">
            <div>
              <label className="mb-[5px] block text-[12px] font-medium text-[var(--mu)]">
                Category
              </label>
              <CustomSelect
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={categoryOptions}
                ariaLabel="Filter by category"
                size="sm"
              />
            </div>

            <div>
              <label className="mb-[5px] block text-[12px] font-medium text-[var(--mu)]">
                Deadline
              </label>
              <CustomSelect
                value={deadlineFilter}
                onChange={(val) => setDeadlineFilter(val as DeadlineFilterKey)}
                options={deadlineOptions}
                ariaLabel="Filter by deadline"
                size="sm"
              />
            </div>

            <div>
              <label className="mb-[5px] block text-[12px] font-medium text-[var(--mu)]">
                Minimum fit
              </label>
              <CustomSelect
                value={minFit}
                onChange={setMinFit}
                options={FIT_OPTIONS}
                ariaLabel="Filter by minimum fit score"
                size="sm"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderItemList = (list: Opportunity[]) => (
    <div className="vigil-card divide-y divide-[var(--bd)] overflow-hidden rounded-[22px]">
      {list.map((item, idx) => {
        const days = daysUntil(item.deadline);
        const isReady = item.st === 'ready';
        const isNeed = item.st === 'need';
        const isUrgent = days !== null && days >= 0 && days <= 14;
        const isClosed = days !== null && days < 0;
        const job = jobsByOppId.get(item.id);
        const statusColor = isReady
          ? 'text-[var(--pr)]'
          : isNeed
            ? 'text-[var(--am)]'
            : 'text-[var(--mu)]';

        return (
          <button
            key={item.id}
            type="button"
            style={{ '--stagger': idx } as CSSProperties}
            onClick={() => onOpen(item)}
            className="group anim-stagger-item flex min-h-[68px] w-full cursor-pointer items-start gap-[12px] border-0 bg-transparent px-[16px] py-[15px] text-left transition-colors duration-150 hover:bg-[var(--s2)]/55 sm:px-[20px]"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-[10px]">
                <h3 className="font-display line-clamp-2 text-[15px] font-semibold leading-[1.35] text-[var(--tx)] transition-colors group-hover:text-[var(--pr)] [overflow-wrap:anywhere]">
                  {item.title}
                </h3>
                {item.match ? (
                  <span className="tabular-nums shrink-0 pt-[1px] text-[13px] font-semibold text-[var(--pr)]">
                    {Number(item.match)}%
                  </span>
                ) : null}
              </div>
              <div className="mt-[4px] flex flex-wrap items-center gap-x-[6px] gap-y-[2px] text-[13px] leading-[1.4] text-[var(--mu)]">
                <span className="max-w-[240px] truncate sm:max-w-[320px]">
                  {item.provider}
                </span>
                {item.category && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{item.category}</span>
                  </>
                )}
                {days !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`tabular-nums ${
                        isUrgent ? 'font-medium text-[var(--rd)]' : ''
                      }`}
                    >
                      {isClosed ? 'Closed' : `${days}d left`}
                    </span>
                  </>
                )}
              </div>
              {job && (
                <p
                  className={`m-0 mt-[4px] line-clamp-1 text-[12.5px] font-medium ${
                    job.status === 'action_needed' || job.status === 'error'
                      ? 'text-[var(--warn-tx)]'
                      : 'text-[var(--pr)]'
                  }`}
                >
                  {job.status === 'ready_for_review'
                    ? `Filled ${job.report?.filledCount || 0} fields`
                    : job.status === 'action_needed'
                      ? 'Needs review'
                      : job.status === 'error'
                        ? 'Failed'
                        : job.status === 'completed'
                          ? 'Submitted'
                          : job.status === 'running'
                            ? 'Running…'
                            : `Scheduled · ${new Date(job.scheduledFor).toLocaleDateString([], {
                                month: 'short',
                                day: 'numeric',
                              })}`}
                </p>
              )}
              {!activeSection && !job && (
                <p className={`m-0 mt-[4px] text-[12.5px] font-medium ${statusColor}`}>
                  {STATUS_LABELS[item.st]}
                </p>
              )}
            </div>
            <ChevronRight className="mt-[2px] h-[16px] w-[16px] shrink-0 text-[var(--mu)] transition-transform duration-150 group-hover:translate-x-[2px] group-hover:text-[var(--pr)]" />
          </button>
        );
      })}
    </div>
  );

  // Drill-down section sub-page
  if (currentSectionDef) {
    return (
      <div key={`section-${currentSectionDef.key}`} className="anim-subpage-in mx-auto max-w-[780px]">
        <div className="mb-[14px]">
          <button
            type="button"
            onClick={() => {
              setActiveSection(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="vigil-press mb-[10px] inline-flex min-h-[34px] cursor-pointer items-center gap-[5px] border-0 bg-transparent p-0 text-[13.5px] font-medium text-[var(--mu)] hover:text-[var(--tx)]"
          >
            <ArrowLeft className="h-[15px] w-[15px]" />
            <span>Applications</span>
          </button>
          <div className="flex items-baseline justify-between gap-[12px]">
            <h1 className="font-display text-[26px] font-bold tracking-[-0.025em] text-[var(--tx)] sm:text-[28px]">
              {currentSectionDef.title}
            </h1>
            <span className="tabular-nums text-[13.5px] font-medium text-[var(--mu)]">
              {currentSectionItems.length}
            </span>
          </div>
        </div>

        {renderToolbar()}

        {currentSectionItems.length === 0 ? (
          <div className="vigil-card rounded-[22px] px-[22px] py-[38px] text-center">
            <p className="m-0 mb-[14px] text-[14px] text-[var(--mu)]">
              No matching items in {currentSectionDef.title}.
            </p>
            {isFiltering ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="vigil-press min-h-[40px] cursor-pointer rounded-full border-0 bg-[var(--pr)] px-[16px] text-[13.5px] font-semibold text-[var(--pt)]"
              >
                Clear filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveSection(null)}
                className="vigil-press min-h-[40px] cursor-pointer rounded-full border border-[var(--bd)] bg-[var(--s)] px-[16px] text-[13.5px] font-semibold text-[var(--tx)]"
              >
                Back
              </button>
            )}
          </div>
        ) : (
          renderItemList(currentSectionItems)
        )}
      </div>
    );
  }

  // Main Applications directory (compact Groups | Timeline switch)
  return (
    <div className="mx-auto max-w-[780px]">
      <div className="mb-[16px] flex items-center justify-between gap-[10px]">
        <h1 className="font-display text-[26px] font-bold tracking-[-0.028em] text-[var(--tx)] sm:text-[30px]">
          Applications
        </h1>
        <div className="flex shrink-0 items-center gap-[8px]">
          {items.length > 0 && (
            <div
              role="group"
              aria-label="Applications layout"
              className="inline-flex h-[36px] items-center rounded-full border border-[var(--bd)] bg-[var(--s)] p-[3px] shadow-xs"
            >
              <button
                type="button"
                onClick={() => updateAppsViewMode('groups')}
                aria-pressed={appsViewMode === 'groups'}
                title="Grouped view"
                className={`vigil-press inline-flex h-[28px] cursor-pointer items-center gap-[4px] rounded-full border-0 px-[9px] text-[12px] font-semibold ${
                  appsViewMode === 'groups'
                    ? 'bg-[var(--pl)] text-[var(--pr)]'
                    : 'bg-transparent text-[var(--mu)] hover:text-[var(--tx)]'
                }`}
              >
                <LayoutList className="h-[13.5px] w-[13.5px]" strokeWidth={2} />
                <span className="hidden sm:inline">Groups</span>
              </button>
              <button
                type="button"
                onClick={() => updateAppsViewMode('timeline')}
                aria-pressed={appsViewMode === 'timeline'}
                title="Timeline view"
                className={`vigil-press inline-flex h-[28px] cursor-pointer items-center gap-[4px] rounded-full border-0 px-[9px] text-[12px] font-semibold ${
                  appsViewMode === 'timeline'
                    ? 'bg-[var(--pl)] text-[var(--pr)]'
                    : 'bg-transparent text-[var(--mu)] hover:text-[var(--tx)]'
                }`}
              >
                <CalendarDays className="h-[13.5px] w-[13.5px]" strokeWidth={2} />
                <span className="hidden sm:inline">Timeline</span>
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={onOpenAddUrl}
            aria-label="Add opportunity from link"
            title="Add link"
            className="vigil-press flex h-[36px] w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-[var(--pr)] text-[var(--pt)] shadow-xs hover:opacity-92 lg:hidden"
          >
            <Plus className="h-[17px] w-[17px]" strokeWidth={2.3} />
          </button>
        </div>
      </div>

      {items.length > 0 && renderToolbar()}

      {items.length === 0 ? (
        <div className="vigil-card rounded-[22px] px-[24px] py-[44px] text-center">
          <h2 className="font-display mb-[6px] text-[18px] font-bold text-[var(--tx)]">
            No applications yet
          </h2>
          <p className="m-0 mb-[18px] text-[14px] text-[var(--mu)]">
            Prepare a match on Matches or add an official link.
          </p>
          <button
            type="button"
            onClick={onOpenAddUrl}
            className="vigil-press min-h-[42px] cursor-pointer rounded-full border border-[var(--bd)] bg-[var(--s)] px-[18px] text-[13.5px] font-semibold text-[var(--tx)] hover:border-[var(--bd-strong)]"
          >
            Add link
          </button>
        </div>
      ) : isFiltering ? (
        baseMatched.length === 0 ? (
          <div className="vigil-card rounded-[22px] px-[22px] py-[38px] text-center">
            <p className="m-0 mb-[14px] text-[14px] text-[var(--mu)]">
              No matching applications.
            </p>
            <button
              type="button"
              onClick={clearAllFilters}
              className="vigil-press min-h-[40px] cursor-pointer rounded-full border-0 bg-[var(--pr)] px-[16px] text-[13.5px] font-semibold text-[var(--pt)]"
            >
              Clear filters
            </button>
          </div>
        ) : (
          renderItemList(sortList(baseMatched))
        )
      ) : appsViewMode === 'timeline' ? (
        timelineBuckets.length === 0 ? (
          <div className="vigil-card rounded-[22px] px-[22px] py-[38px] text-center">
            <p className="m-0 text-[14px] text-[var(--mu)]">
              No active deadlines to plot yet.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-[14px]">
            {timelineBuckets.map((bucket) => (
              <section key={bucket.key}>
                <div className="mb-[7px] flex items-baseline justify-between gap-[8px] px-[4px]">
                  <h2 className={`font-display m-0 text-[13.5px] font-bold ${bucket.tone}`}>
                    {bucket.label}
                  </h2>
                  <span className="tabular-nums text-[12px] text-[var(--mu)]">
                    {bucket.list.length}
                  </span>
                </div>
                {renderItemList(bucket.list)}
              </section>
            ))}
          </div>
        )
      ) : (
        <div className="vigil-card overflow-hidden rounded-[22px]">
          {sectionSummaries.map(({ key, title, Icon, tone, list, dueSoon }, idx) => (
            <button
              key={key}
              type="button"
              style={{ '--stagger': idx } as CSSProperties}
              onClick={() => {
                setActiveSection(key);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`group anim-stagger-item flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-[12px] border-0 bg-transparent px-[18px] py-[14px] text-left transition-colors duration-150 hover:bg-[var(--s2)]/65 ${
                idx < sectionSummaries.length - 1 ? 'border-b border-[var(--bd)]' : ''
              }`}
            >
              <div className="flex min-w-0 items-center gap-[12px]">
                <Icon className={`h-[17px] w-[17px] shrink-0 ${tone}`} strokeWidth={2} />
                <span className="font-display truncate text-[15.5px] font-semibold text-[var(--tx)] transition-colors group-hover:text-[var(--pr)]">
                  {title}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-[10px]">
                {dueSoon > 0 && (
                  <span className="tabular-nums text-[12px] font-medium text-[var(--rd)]">
                    {dueSoon} due soon
                  </span>
                )}
                <span className="tabular-nums text-[13.5px] font-medium text-[var(--mu)]">
                  {list.length}
                </span>
                <ChevronRight className="h-[16px] w-[16px] text-[var(--mu)] transition-transform duration-150 group-hover:translate-x-[2px] group-hover:text-[var(--pr)]" />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
