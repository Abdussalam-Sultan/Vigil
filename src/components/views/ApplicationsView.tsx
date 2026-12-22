import { useMemo, useState } from 'react';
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
  { title: 'Waiting on Today', filter: (i) => i.st === 'new' },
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
    // Urgent deadline first (null/closed pushed to bottom)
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
      <div className="mb-[14px] flex items-start justify-between gap-[12px]">
        <div>
          <h1 className="font-display mb-[4px] text-[30px] font-bold">Applications</h1>
          <p className="m-0 text-[var(--mu)]">
            Everything Vigil has worked on for you.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddUrl}
          className="cursor-pointer whitespace-nowrap shrink-0 rounded-[14px] border-0 bg-[var(--pr)] px-[14px] py-[10px] text-[14px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.96]"
        >
          + Add link
        </button>
      </div>

      {/* Search, Sort & Filter Toolbar */}
      {items.length > 0 && (
        <div className="vigil-card mb-[16px] rounded-[22px] p-[14px]">
          <div className="flex flex-col gap-[10px] sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <ClearableInput
                value={query}
                onChange={setQuery}
                placeholder="Search title or organization…"
                ariaLabel="Search applications"
                className="py-[10px] text-[15px]"
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ApplicationSort)}
              aria-label="Sort applications"
              className="w-full cursor-pointer rounded-[14px] border-[1.5px] border-transparent bg-[var(--bg)] px-[12px] py-[10px] text-[14px] font-medium text-[var(--tx)] transition-colors focus:border-[var(--pr)] focus:bg-[var(--s)] focus:outline-none sm:w-auto sm:min-w-[164px]"
            >
              {APPLICATION_SORTS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  Sort: {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-[10px] flex flex-wrap gap-[6px]">
            {APPLICATION_FILTERS.map((opt) => {
              const count = counts[opt.key] || 0;
              const active = statusFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setStatusFilter(opt.key)}
                  aria-pressed={active}
                  className={`cursor-pointer whitespace-nowrap shrink-0 rounded-full border-[1.5px] px-[11px] py-[5px] text-[12.5px] font-medium transition-all duration-150 active:scale-[0.96] ${
                    active
                      ? 'border-[var(--pr)] bg-[var(--pr)] text-[var(--pt)]'
                      : 'border-[var(--bd)] bg-[var(--s)] text-[var(--tx)] hover:border-[var(--pr)]/60'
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
        </div>
      )}

      {items.length === 0 ? (
        <div className="vigil-card rounded-[26px] px-[16px] py-[32px] text-center text-[var(--mu)]">
          <p className="m-0">Nothing yet. Approve a match on Today or paste a link to start.</p>
        </div>
      ) : populatedSections.length === 0 ? (
        <div className="vigil-card rounded-[26px] px-[16px] py-[28px] text-center text-[var(--mu)]">
          <p className="m-0 mb-[12px]">No applications match your current filter.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setStatusFilter('all');
            }}
            className="cursor-pointer rounded-[12px] border-0 bg-[var(--s2)] px-[14px] py-[8px] text-[13.5px] font-semibold text-[var(--tx)] transition-all duration-150 hover:opacity-90"
          >
            Clear filters
          </button>
        </div>
      ) : (
        populatedSections.map((sec) => (
          <section key={sec.title}>
            <div className="mx-[4px] mt-[20px] mb-[8px] text-[13px] font-semibold text-[var(--mu)]">
              {sec.title}
            </div>
            <div className="vigil-card mb-[14px] overflow-hidden rounded-[22px] lg:grid lg:grid-cols-2 lg:overflow-visible lg:bg-transparent lg:shadow-none lg:gap-[12px]">
              {sec.list.map((item, idx) => {
                const days = daysUntil(item.deadline);
                const isReady = item.st === 'ready';
                const isNeed = item.st === 'need';
                const isUrgent = days !== null && days >= 0 && days <= 14;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpen(item)}
                    className={`flex w-full cursor-pointer items-center gap-[12px] border-0 bg-transparent px-[16px] py-[14px] text-left transition-all duration-150 hover:bg-[var(--bg)]/60 active:bg-[var(--bg)] lg:rounded-[20px] lg:bg-[var(--s)] lg:shadow-[var(--sh)] lg:hover:-translate-y-[1px] ${
                      idx < sec.list.length - 1
                        ? 'border-b border-[var(--bd)] lg:border-b-0'
                        : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-[16px] font-bold text-[var(--tx)]">
                        {item.title}
                      </h3>
                      <p className="m-0 text-[13px] text-[var(--mu)] [overflow-wrap:anywhere]">
                        {item.provider}
                        {item.category ? ` · ${item.category}` : ''}
                        {item.isOfficialSource ? ' · Official' : ''}
                        {days !== null && days >= 0 && (
                          <span className={isUrgent ? 'font-medium text-[var(--rd)]' : ''}>
                            {' '}
                            · {days} days left
                          </span>
                        )}
                        {item.match ? ` · ${Number(item.match)}% fit` : ''}
                        {(() => {
                          const job = jobsByOppId.get(item.id);
                          if (!job) return null;
                          if (job.status === 'ready_for_review') {
                            return <span className="font-medium text-[var(--pr)]"> · Review ready</span>;
                          }
                          if (job.status === 'action_needed') {
                            return <span className="font-medium text-[var(--warn-tx)]"> · Needs login/check</span>;
                          }
                          if (job.status === 'running') {
                            return <span className="font-medium text-[var(--pr)]"> · Running</span>;
                          }
                          return (
                            <span className="font-medium text-[var(--pr)]">
                              {' · '}
                              {new Date(job.scheduledFor).toLocaleDateString([], {
                                month: 'short',
                                day: 'numeric',
                              })}
                            </span>
                          );
                        })()}
                      </p>
                    </div>
                    <span
                      className="rounded-full px-[10px] py-[3px] text-[12px] font-semibold whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: isReady
                          ? 'var(--pl)'
                          : isNeed
                            ? 'var(--warn-bg)'
                            : 'var(--s2)',
                        color: isReady
                          ? 'var(--pr)'
                          : isNeed
                            ? 'var(--warn-tx)'
                            : 'var(--tx)',
                      }}
                    >
                      {STATUS_LABELS[item.st]}
                    </span>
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
