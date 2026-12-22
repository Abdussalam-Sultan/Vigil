import { useMemo, useState } from 'react';
import { ChevronRight, Plus, SlidersHorizontal, X } from 'lucide-react';
import {
  APPLICATION_DEADLINE_FILTERS,
  APPLICATION_FILTERS,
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

interface ApplicationsViewProps {
  items: Opportunity[];
  automationJobs?: AutomationJobSummary[];
  onOpen: (item: Opportunity) => void;
  onOpenAddUrl: () => void;
}

type DeadlineFilterKey = 'all' | 'soon' | 'open' | 'rolling' | 'closed';

interface SectionDef {
  key: OpportunityStatus;
  title: string;
  filter: (item: Opportunity) => boolean;
}

const SECTIONS: SectionDef[] = [
  { key: 'need', title: 'Needs you', filter: (i) => i.st === 'need' },
  { key: 'ready', title: 'Ready to submit', filter: (i) => i.st === 'ready' || i.st === 'busy' },
  { key: 'done', title: 'Submitted', filter: (i) => i.st === 'done' },
  { key: 'new', title: 'Waiting', filter: (i) => i.st === 'new' },
  { key: 'skip', title: 'Skipped', filter: (i) => i.st === 'skip' },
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
  // Open upcoming (0) -> Rolling/check site (1) -> Closed (2)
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
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OpportunityStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [deadlineFilter, setDeadlineFilter] = useState<DeadlineFilterKey>('all');
  const [minFit, setMinFit] = useState<number>(0);
  const [sortBy, setSortBy] = useState<ApplicationSort>('deadline');
  const [showMoreFilters, setShowMoreFilters] = useState(false);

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

  // Base filtered list (excluding status) so status tab counts stay accurate for active search/category/deadline/fit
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

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: baseMatched.length };
    baseMatched.forEach((item) => {
      const key = item.st === 'busy' ? 'ready' : item.st;
      map[key] = (map[key] || 0) + 1;
    });
    return map;
  }, [baseMatched]);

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

  const filtered = useMemo(() => {
    const byStatus =
      statusFilter === 'all'
        ? baseMatched
        : baseMatched.filter((item) =>
            statusFilter === 'ready'
              ? item.st === 'ready' || item.st === 'busy'
              : item.st === statusFilter
          );
    return sortList(byStatus);
  }, [baseMatched, statusFilter, sortBy]);

  const activeAdvancedCount =
    (categoryFilter !== 'all' ? 1 : 0) +
    (deadlineFilter !== 'all' ? 1 : 0) +
    (minFit > 0 ? 1 : 0);
  const isFiltered =
    statusFilter !== 'all' || query.trim().length > 0 || activeAdvancedCount > 0;

  const clearAllFilters = () => {
    setQuery('');
    setStatusFilter('all');
    setCategoryFilter('all');
    setDeadlineFilter('all');
    setMinFit(0);
  };

  const populatedSections = useMemo(() => {
    if (statusFilter !== 'all') {
      const label =
        APPLICATION_FILTERS.find((f) => f.key === statusFilter)?.label || 'Results';
      return filtered.length > 0
        ? [{ title: `${label} (${filtered.length})`, list: filtered }]
        : [];
    }
    return SECTIONS.map((sec) => ({
      title: sec.title,
      list: sortList(baseMatched.filter(sec.filter)),
    })).filter((sec) => sec.list.length > 0);
  }, [baseMatched, filtered, statusFilter, sortBy]);

  return (
    <div className="anim-fade-up">
      <div className="mb-[18px] flex items-end justify-between gap-[12px]">
        <div>
          <h1 className="font-display mb-[4px] text-[28px] font-bold tracking-[-0.025em] sm:text-[32px]">
            Applications
          </h1>
          <p className="m-0 text-[14.5px] text-[var(--mu)]">
            Track drafts, deadlines, and automated portal runs.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddUrl}
          className="inline-flex min-h-[42px] cursor-pointer items-center gap-[5px] rounded-[12px] border-0 bg-[var(--pr)] px-[14px] py-[9px] text-[13.5px] font-semibold text-[var(--pt)] whitespace-nowrap shrink-0 transition-opacity hover:opacity-92 active:scale-[0.97] lg:hidden"
        >
          <Plus className="h-[16px] w-[16px]" strokeWidth={2.4} />
          Add link
        </button>
      </div>

      {/* Accurate Search, Sort & Filter Toolbar */}
      {items.length > 0 && (
        <div className="mb-[18px]">
          <div className="flex items-center gap-[8px]">
            <div className="min-w-0 flex-1">
              <ClearableInput
                value={query}
                onChange={setQuery}
                placeholder="Search title, provider, category, or fit…"
                ariaLabel="Search applications"
                className="border-[var(--bd)] bg-[var(--s)] py-[10px] text-[14.5px]"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowMoreFilters((v) => !v)}
              aria-expanded={showMoreFilters}
              className={`inline-flex min-h-[44px] cursor-pointer items-center gap-[6px] rounded-[12px] border px-[12px] text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                showMoreFilters || activeAdvancedCount > 0
                  ? 'border-[var(--pr)] bg-[var(--pl)]/55 text-[var(--pr)]'
                  : 'border-[var(--bd)] bg-[var(--s)] text-[var(--tx)] hover:bg-[var(--s2)]/70'
              }`}
            >
              <SlidersHorizontal className="h-[15px] w-[15px]" />
              <span className="hidden sm:inline">Filters</span>
              {activeAdvancedCount > 0 && (
                <span className="tabular-nums text-[12px]">({activeAdvancedCount})</span>
              )}
            </button>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ApplicationSort)}
              aria-label="Sort applications"
              className="min-h-[44px] max-w-[126px] cursor-pointer rounded-[12px] border border-[var(--bd)] bg-[var(--s)] px-[10px] py-[9px] text-[13.5px] font-medium text-[var(--tx)] focus:border-[var(--pr)] focus:outline-none sm:max-w-none sm:min-w-[156px] sm:px-[12px]"
            >
              {APPLICATION_SORTS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Expandable Category, Deadline & Fit Filters */}
          {showMoreFilters && (
            <div className="mt-[10px] rounded-[18px] border border-[var(--bd)] bg-[var(--s)] p-[14px] anim-fade-up">
              <div className="mb-[10px] flex items-center justify-between gap-[8px]">
                <span className="text-[12.5px] font-semibold text-[var(--tx)]">
                  Refine results
                </span>
                <div className="flex items-center gap-[10px]">
                  {isFiltered && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-semibold text-[var(--pr)] hover:underline"
                    >
                      Reset all
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowMoreFilters(false)}
                    aria-label="Close filters"
                    className="flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full border-0 bg-[var(--bg)] text-[var(--mu)] hover:text-[var(--tx)]"
                  >
                    <X className="h-[14px] w-[14px]" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-[10px] sm:grid-cols-3">
                <div>
                  <label className="mb-[4px] block text-[12px] font-medium text-[var(--mu)]">
                    Category
                  </label>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    aria-label="Filter by category"
                    className="min-h-[40px] w-full cursor-pointer rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] px-[10px] text-[13.5px] text-[var(--tx)] focus:border-[var(--pr)] focus:outline-none"
                  >
                    <option value="all">All categories</option>
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-[4px] block text-[12px] font-medium text-[var(--mu)]">
                    Deadline
                  </label>
                  <select
                    value={deadlineFilter}
                    onChange={(e) => setDeadlineFilter(e.target.value as DeadlineFilterKey)}
                    aria-label="Filter by deadline"
                    className="min-h-[40px] w-full cursor-pointer rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] px-[10px] text-[13.5px] text-[var(--tx)] focus:border-[var(--pr)] focus:outline-none"
                  >
                    {APPLICATION_DEADLINE_FILTERS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-[4px] block text-[12px] font-medium text-[var(--mu)]">
                    Minimum fit
                  </label>
                  <select
                    value={minFit}
                    onChange={(e) => setMinFit(Number(e.target.value))}
                    aria-label="Filter by minimum fit score"
                    className="min-h-[40px] w-full cursor-pointer rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] px-[10px] text-[13.5px] text-[var(--tx)] focus:border-[var(--pr)] focus:outline-none"
                  >
                    <option value={0}>Any score</option>
                    <option value={65}>65%+ fit</option>
                    <option value={75}>75%+ fit</option>
                    <option value={85}>85%+ fit</option>
                    <option value={90}>90%+ fit</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Status Segmented Filter Strip with Accurate Live Counts */}
          <div className="mt-[10px] flex items-center justify-between gap-[10px]">
            <div className="no-scrollbar -mx-[16px] flex flex-1 gap-[6px] overflow-x-auto px-[16px] pb-[2px] lg:mx-0 lg:px-0">
              {APPLICATION_FILTERS.map((opt) => {
                const count = counts[opt.key] || 0;
                const active = statusFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setStatusFilter(opt.key)}
                    aria-pressed={active}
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

            {isFiltered && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="hidden cursor-pointer whitespace-nowrap shrink-0 border-0 bg-transparent px-[4px] py-[6px] text-[13px] font-semibold text-[var(--pr)] hover:underline sm:inline-block"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="vigil-card rounded-[24px] border border-[var(--bd)]/70 px-[24px] py-[44px] text-center">
          <h2 className="font-display mb-[6px] text-[19px] font-bold text-[var(--tx)]">
            No applications yet
          </h2>
          <p className="m-0 mb-[18px] text-[14px] text-[var(--mu)]">
            Prepare a match on Today or paste any official scholarship link.
          </p>
          <button
            type="button"
            onClick={onOpenAddUrl}
            className="min-h-[44px] cursor-pointer rounded-[12px] border border-[var(--bd)] bg-[var(--s)] px-[18px] py-[10px] text-[14px] font-semibold text-[var(--tx)] hover:bg-[var(--s2)]"
          >
            Paste a link
          </button>
        </div>
      ) : populatedSections.length === 0 ? (
        <div className="vigil-card rounded-[24px] border border-[var(--bd)]/70 px-[22px] py-[38px] text-center">
          <h2 className="font-display mb-[5px] text-[18px] font-bold text-[var(--tx)]">
            No matching applications
          </h2>
          <p className="m-0 mb-[16px] text-[14px] text-[var(--mu)]">
            Try clearing your search or widening one of your filters.
          </p>
          <button
            type="button"
            onClick={clearAllFilters}
            className="min-h-[42px] cursor-pointer rounded-[11px] border-0 bg-[var(--pr)] px-[18px] py-[9px] text-[13.5px] font-semibold text-[var(--pt)]"
          >
            Clear all filters
          </button>
        </div>
      ) : (
        populatedSections.map((sec) => (
          <section key={sec.title} className="mb-[22px]">
            <div className="mx-[4px] mb-[8px] flex items-baseline justify-between gap-[8px]">
              <h2 className="font-display text-[13.5px] font-semibold text-[var(--mu)]">
                {sec.title}
              </h2>
              <span className="tabular-nums text-[12px] text-[var(--mu)]">
                {sec.list.length} item{sec.list.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="vigil-card overflow-hidden rounded-[20px] border border-[var(--bd)]/70 lg:grid lg:grid-cols-2 lg:gap-[12px] lg:overflow-visible lg:border-0 lg:bg-transparent lg:shadow-none">
              {sec.list.map((item, idx) => {
                const days = daysUntil(item.deadline);
                const isReady = item.st === 'ready';
                const isNeed = item.st === 'need';
                const isUrgent = days !== null && days >= 0 && days <= 14;
                const isClosed = days !== null && days < 0;
                const job = jobsByOppId.get(item.id);
                const statusColor = isReady
                  ? 'text-[var(--pr)]'
                  : isNeed
                    ? 'text-[var(--warn-tx)]'
                    : 'text-[var(--mu)]';

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpen(item)}
                    className={`flex min-h-[72px] w-full cursor-pointer items-center gap-[12px] border-0 bg-transparent px-[18px] py-[14px] text-left transition-colors duration-150 hover:bg-[var(--bg)]/60 active:bg-[var(--bg)] lg:rounded-[18px] lg:border lg:border-[var(--bd)]/70 lg:bg-[var(--s)] lg:hover:border-[var(--pr)]/40 ${
                      idx < sec.list.length - 1
                        ? 'border-b border-[var(--bd)] lg:border-b'
                        : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-[8px]">
                        <h3 className="font-display truncate text-[15.5px] font-bold text-[var(--tx)]">
                          {item.title}
                        </h3>
                        {item.match ? (
                          <span className="tabular-nums shrink-0 text-[13px] font-semibold text-[var(--pr)]">
                            {Number(item.match)}%
                          </span>
                        ) : null}
                      </div>
                      <p className="m-0 mt-[3px] truncate text-[13px] text-[var(--mu)]">
                        {item.provider}
                        {item.category ? ` · ${item.category}` : ''}
                        {days !== null && (
                          <span
                            className={`tabular-nums ${
                              isUrgent
                                ? 'font-medium text-[var(--rd)]'
                                : isClosed
                                  ? 'text-[var(--mu)]/70'
                                  : ''
                            }`}
                          >
                            {' · '}
                            {isClosed ? 'Closed' : `${days}d left`}
                          </span>
                        )}
                      </p>
                      <p className="m-0 mt-[4px] text-[12px] font-semibold">
                        <span className={statusColor}>{STATUS_LABELS[item.st]}</span>
                        {job && (
                          <span
                            className={`font-medium ${
                              job.status === 'action_needed' || job.status === 'error'
                                ? 'text-[var(--warn-tx)]'
                                : 'text-[var(--pr)]'
                            }`}
                          >
                            {' · '}
                            {job.status === 'ready_for_review'
                              ? `Filled ${job.report?.filledCount || 0} — review`
                              : job.status === 'action_needed'
                                ? 'Needs login/check'
                                : job.status === 'error'
                                  ? 'Run failed — retry'
                                  : job.status === 'completed'
                                    ? 'Submitted'
                                    : job.status === 'running'
                                      ? 'Filling form…'
                                      : `Run ${new Date(job.scheduledFor).toLocaleDateString([], {
                                          month: 'short',
                                          day: 'numeric',
                                        })}`}
                          </span>
                        )}
                      </p>
                    </div>
                    <ChevronRight className="h-[17px] w-[17px] shrink-0 text-[var(--mu)]/60" />
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
