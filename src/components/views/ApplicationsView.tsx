import { useMemo, useState } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import {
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

interface SectionDef {
  title: string;
  filter: (item: Opportunity) => boolean;
}

const SECTIONS: SectionDef[] = [
  { title: 'Needs you', filter: (i) => i.st === 'need' },
  { title: 'Ready to submit', filter: (i) => i.st === 'ready' || i.st === 'busy' },
  { title: 'Submitted', filter: (i) => i.st === 'done' },
  { title: 'Waiting', filter: (i) => i.st === 'new' },
  { title: 'Skipped', filter: (i) => i.st === 'skip' },
];

export function ApplicationsView({
  items,
  automationJobs = [],
  onOpen,
  onOpenAddUrl,
}: ApplicationsViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OpportunityStatus>('all');
  const [sortBy, setSortBy] = useState<ApplicationSort>('deadline');

  const jobsByOppId = useMemo(() => {
    const map = new Map<string, AutomationJobSummary>();
    for (const job of automationJobs) {
      if (job.status === 'cancelled') continue;
      if (!map.has(job.opportunityId)) map.set(job.opportunityId, job);
    }
    return map;
  }, [automationJobs]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: items.length };
    items.forEach((item) => {
      const key = item.st === 'busy' ? 'ready' : item.st;
      map[key] = (map[key] || 0) + 1;
    });
    return map;
  }, [items]);

  const sortList = (list: Opportunity[]) => {
    const copy = [...list];
    if (sortBy === 'match') {
      return copy.sort((a, b) => (Number(b.match) || 0) - (Number(a.match) || 0));
    }
    if (sortBy === 'recent') {
      return copy.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }
    return copy.sort((a, b) => {
      const da = daysUntil(a.deadline);
      const db = daysUntil(b.deadline);
      const va = da === null || da < 0 ? 9999 : da;
      const vb = db === null || db < 0 ? 9999 : db;
      return va - vb;
    });
  };

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return sortList(
      items.filter((item) => {
        if (statusFilter !== 'all') {
          const matchesStatus =
            statusFilter === 'ready'
              ? item.st === 'ready' || item.st === 'busy'
              : item.st === statusFilter;
          if (!matchesStatus) return false;
        }
        if (needle) {
          const hay = `${item.title} ${item.provider} ${item.amount || ''}`.toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      })
    );
  }, [items, query, statusFilter, sortBy]);

  const isFiltered = statusFilter !== 'all' || query.trim().length > 0;

  const populatedSections = useMemo(() => {
    if (isFiltered) {
      return filtered.length > 0
        ? [{ title: `${filtered.length} result${filtered.length === 1 ? '' : 's'}`, list: filtered }]
        : [];
    }
    return SECTIONS.map((sec) => ({
      title: sec.title,
      list: sortList(items.filter(sec.filter)),
    })).filter((sec) => sec.list.length > 0);
  }, [filtered, isFiltered, items, sortBy]);

  return (
    <div className="anim-fade-up">
      <div className="mb-[14px] flex items-end justify-between gap-[12px]">
        <div>
          <h1 className="font-display mb-[3px] text-[28px] font-bold">Applications</h1>
          <p className="m-0 text-[14.5px] text-[var(--mu)]">
            Track drafts, deadlines, and scheduled runs.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddUrl}
          className="inline-flex min-h-[42px] cursor-pointer items-center gap-[5px] rounded-[12px] border-0 bg-[var(--pr)] px-[14px] py-[9px] text-[13.5px] font-semibold text-[var(--pt)] whitespace-nowrap shrink-0 transition-opacity hover:opacity-95 active:scale-[0.96]"
        >
          <Plus className="h-[16px] w-[16px]" strokeWidth={2.4} />
          Add link
        </button>
      </div>

      {/* Compact Search, Sort & Swipeable Filter Row */}
      {items.length > 0 && (
        <div className="mb-[14px]">
          <div className="flex items-center gap-[8px]">
            <div className="min-w-0 flex-1">
              <ClearableInput
                value={query}
                onChange={setQuery}
                placeholder="Search opportunities…"
                ariaLabel="Search applications"
                className="bg-[var(--s)] py-[11px] text-[15px] shadow-[var(--sh)]"
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ApplicationSort)}
              aria-label="Sort applications"
              className="min-h-[46px] max-w-[132px] cursor-pointer rounded-[14px] border-0 bg-[var(--s)] px-[10px] py-[10px] text-[13.5px] font-medium text-[var(--tx)] shadow-[var(--sh)] focus:outline-none sm:max-w-none sm:min-w-[152px] sm:px-[12px]"
            >
              {APPLICATION_SORTS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="no-scrollbar -mx-[16px] mt-[10px] flex gap-[6px] overflow-x-auto px-[16px] pb-[2px] lg:mx-0 lg:px-0">
            {APPLICATION_FILTERS.map((opt) => {
              const count = counts[opt.key] || 0;
              const active = statusFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setStatusFilter(opt.key)}
                  aria-pressed={active}
                  className={`min-h-[38px] cursor-pointer whitespace-nowrap shrink-0 rounded-[12px] border-0 px-[12px] py-[7px] text-[13px] font-semibold transition-colors active:scale-[0.96] ${
                    active
                      ? 'bg-[var(--pr)] text-[var(--pt)]'
                      : 'bg-[var(--s)] text-[var(--mu)] hover:text-[var(--tx)] shadow-[var(--sh)]'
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
        </div>
      )}

      {items.length === 0 ? (
        <div className="vigil-card rounded-[24px] px-[22px] py-[40px] text-center">
          <h2 className="font-display mb-[6px] text-[18px] font-bold text-[var(--tx)]">
            No applications yet
          </h2>
          <p className="m-0 mb-[16px] text-[14px] text-[var(--mu)]">
            Prepare a match on Today or paste any official scholarship link.
          </p>
          <button
            type="button"
            onClick={onOpenAddUrl}
            className="min-h-[44px] cursor-pointer rounded-[12px] border-0 bg-[var(--s2)] px-[16px] py-[10px] text-[14px] font-semibold text-[var(--tx)]"
          >
            Paste a link
          </button>
        </div>
      ) : populatedSections.length === 0 ? (
        <div className="vigil-card rounded-[24px] px-[20px] py-[32px] text-center text-[var(--mu)]">
          <p className="m-0 mb-[12px] text-[14.5px]">No matches for this filter.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setStatusFilter('all');
            }}
            className="min-h-[42px] cursor-pointer rounded-[12px] border-0 bg-[var(--s2)] px-[16px] py-[9px] text-[13.5px] font-semibold text-[var(--tx)]"
          >
            Clear filters
          </button>
        </div>
      ) : (
        populatedSections.map((sec) => (
          <section key={sec.title} className="mb-[18px]">
            <h2 className="font-display mx-[4px] mb-[8px] text-[13px] font-semibold text-[var(--mu)]">
              {sec.title}
            </h2>
            <div className="vigil-card overflow-hidden rounded-[22px] lg:grid lg:grid-cols-2 lg:gap-[12px] lg:overflow-visible lg:bg-transparent lg:shadow-none">
              {sec.list.map((item, idx) => {
                const days = daysUntil(item.deadline);
                const isReady = item.st === 'ready';
                const isNeed = item.st === 'need';
                const isUrgent = days !== null && days >= 0 && days <= 14;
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
                    className={`flex min-h-[68px] w-full cursor-pointer items-center gap-[12px] border-0 bg-transparent px-[16px] py-[13px] text-left transition-colors duration-150 hover:bg-[var(--bg)]/60 active:bg-[var(--bg)] lg:rounded-[18px] lg:bg-[var(--s)] lg:shadow-[var(--sh)] ${
                      idx < sec.list.length - 1
                        ? 'border-b border-[var(--bd)] lg:border-b-0'
                        : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display truncate text-[15.5px] font-bold text-[var(--tx)]">
                        {item.title}
                      </h3>
                      <p className="m-0 mt-[2px] truncate text-[13px] text-[var(--mu)]">
                        {item.provider}
                        {days !== null && days >= 0 && (
                          <span className={isUrgent ? 'font-medium text-[var(--rd)]' : ''}>
                            {' '}
                            · {days}d left
                          </span>
                        )}
                        {item.match ? ` · ${Number(item.match)}%` : ''}
                      </p>
                      <p className="m-0 mt-[3px] text-[12px] font-semibold">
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
                    <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--mu)]/70" />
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
