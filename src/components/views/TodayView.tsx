import { ArrowUpRight, Check, Circle, Plus, RefreshCw } from 'lucide-react';
import { TIER_LABELS } from '../../constants/vigil';
import type { Opportunity, VigilState } from '../../types/vigil';
import {
  countDoneToday,
  daysUntil,
  greetingForHour,
  hasRequirement,
  missingRequirements,
  profileCompletion,
} from '../../utils/vigil';
import { ProgressRing } from '../ui/ProgressRing';

interface TodayViewProps {
  state: VigilState;
  busy: boolean;
  onSkip: (item: Opportunity) => void;
  onApply: (item: Opportunity) => void;
  onScan: () => void;
  onOpenProfile: () => void;
  onOpenQueue: () => void;
  onOpenAddUrl: () => void;
  onBringToFront: (id: string) => void;
}

export function TodayView({
  state,
  busy,
  onSkip,
  onApply,
  onScan,
  onOpenProfile,
  onOpenQueue,
  onOpenAddUrl,
  onBringToFront,
}: TodayViewProps) {
  const waiting = state.items.filter((i) => i.st === 'new');
  const current = waiting[0];
  const upNext = waiting.slice(1);
  const done = countDoneToday(state);
  const completion = profileCompletion(state);
  const greeting = greetingForHour(state.p.name);

  return (
    <div className="anim-fade-up lg:grid lg:grid-cols-[minmax(0,1fr)_316px] lg:items-start lg:gap-[24px]">
      {/* Main Focus Column */}
      <div className="min-w-0">
        {/* Compact Calm Hero Banner */}
        <div
          className="mb-[14px] flex items-center gap-[14px] rounded-[24px] px-[18px] py-[16px] text-white"
          style={{ background: 'linear-gradient(135deg, var(--h1), var(--h2))' }}
        >
          <ProgressRing done={done} cap={state.cap} />
          <div className="min-w-0 flex-1">
            <h1 className="font-display mb-[3px] text-[23px] font-bold leading-[1.15] text-white sm:text-[26px]">
              {greeting}
            </h1>
            <p className="tabular-nums m-0 text-[13.5px] text-white/85">
              {done} of {state.cap} prepared · {waiting.length} waiting
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddUrl}
            aria-label="Add opportunity from link"
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-[5px] rounded-[12px] border border-white/25 bg-white/15 px-[12px] py-[8px] text-[13px] font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-white/25 active:scale-[0.96]"
          >
            <Plus className="h-[15px] w-[15px]" strokeWidth={2.4} />
            <span>Add</span>
          </button>
        </div>

        {/* Main Match Card or Caught-Up State */}
        {!current ? (
          <div className="vigil-card mb-[14px] rounded-[24px] px-[22px] py-[36px] text-center">
            <h2 className="font-display mb-[6px] text-[22px] font-bold text-[var(--tx)]">
              {busy ? 'Looking for matches…' : 'You’re all caught up'}
            </h2>
            <p className="m-0 mx-auto max-w-[300px] text-[14.5px] text-[var(--mu)]">
              {busy
                ? 'Fresh opportunities from official sources will appear right here.'
                : `Next automatic check runs at ${state.time}.`}
            </p>
            <div className="mt-[22px] flex flex-col gap-[10px] sm:flex-row sm:justify-center">
              <button
                type="button"
                disabled={busy}
                onClick={onScan}
                className="inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-[8px] rounded-[14px] border-0 bg-[var(--pr)] px-[18px] py-[12px] text-[15px] font-semibold text-[var(--pt)] transition-opacity hover:opacity-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className={`h-[16px] w-[16px] ${busy ? 'animate-spin' : ''}`} />
                {busy ? 'Searching…' : 'Find new matches'}
              </button>
              <button
                type="button"
                onClick={onOpenAddUrl}
                className="min-h-[48px] flex-1 cursor-pointer rounded-[14px] border-0 bg-[var(--s2)] px-[18px] py-[12px] text-[15px] font-semibold text-[var(--tx)] transition-opacity hover:opacity-90 active:scale-[0.98]"
              >
                Paste a link
              </button>
            </div>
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
            onOpenQueue={onOpenQueue}
          />
        )}

        {/* Calm Mobile Profile Completion Row */}
        {completion < 80 && (
          <button
            type="button"
            onClick={onOpenProfile}
            className="vigil-card mt-[12px] flex w-full cursor-pointer items-center gap-[14px] rounded-[20px] border-0 px-[16px] py-[14px] text-left transition-transform active:scale-[0.985] lg:hidden"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-[8px]">
                <span className="text-[14px] font-semibold text-[var(--tx)]">
                  Complete your profile
                </span>
                <span className="tabular-nums text-[12.5px] font-semibold text-[var(--pr)]">
                  {completion}%
                </span>
              </div>
              <div className="mt-[7px] h-[6px] overflow-hidden rounded-full bg-[var(--s2)]">
                <i
                  className="block h-full rounded-full bg-[var(--pr)] transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  style={{ width: `${completion}%` }}
                />
              </div>
            </div>
            <span className="shrink-0 text-[13px] font-semibold text-[var(--pr)]">
              Finish
            </span>
          </button>
        )}
      </div>

      {/* Desktop Companion Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:gap-[16px]">
        <div className="vigil-card rounded-[24px] p-[18px]">
          <div className="mb-[12px] flex items-baseline justify-between gap-[8px]">
            <h3 className="font-display text-[17px] font-bold text-[var(--tx)]">
              Up next
            </h3>
            <span className="tabular-nums text-[12.5px] text-[var(--mu)]">
              {upNext.length} waiting
            </span>
          </div>

          {upNext.length === 0 ? (
            <p className="m-0 text-[13.5px] leading-[1.5] text-[var(--mu)]">
              Your queue is empty. Search for more matches or paste any official link.
            </p>
          ) : (
            <div className="flex flex-col">
              {upNext.slice(0, 5).map((item, idx) => {
                const d = daysUntil(item.deadline);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onBringToFront(item.id)}
                    className={`flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-[10px] border-0 bg-transparent px-[4px] py-[10px] text-left transition-colors hover:bg-[var(--bg)]/70 rounded-[10px] ${
                      idx < Math.min(upNext.length, 5) - 1
                        ? 'border-b border-[var(--bd)] rounded-b-none'
                        : ''
                    }`}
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
                    <span className="tabular-nums shrink-0 text-[13.5px] font-bold text-[var(--pr)]">
                      {Number(item.match) || 0}%
                    </span>
                  </button>
                );
              })}
              {upNext.length > 5 && (
                <button
                  type="button"
                  onClick={onOpenQueue}
                  className="mt-[6px] min-h-[38px] cursor-pointer border-0 bg-transparent text-center text-[13px] font-semibold text-[var(--pr)] hover:underline"
                >
                  View all {upNext.length}
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={onScan}
            className="mt-[12px] inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-[6px] rounded-[12px] border-0 bg-[var(--s2)] px-[12px] py-[9px] text-[13px] font-semibold text-[var(--tx)] transition-opacity hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
          >
            <RefreshCw className={`h-[14px] w-[14px] ${busy ? 'animate-spin' : ''}`} />
            {busy ? 'Searching…' : 'Search for more'}
          </button>
        </div>

        {/* Desktop Profile Summary */}
        <div className="vigil-card rounded-[24px] p-[18px]">
          <div className="flex items-baseline justify-between gap-[8px]">
            <span className="text-[14.5px] font-semibold text-[var(--tx)]">
              Profile readiness
            </span>
            <span className="tabular-nums text-[13px] font-semibold text-[var(--pr)]">
              {completion}%
            </span>
          </div>
          <div className="mt-[8px] mb-[10px] h-[6px] overflow-hidden rounded-full bg-[var(--s2)]">
            <i
              className="block h-full rounded-full bg-[var(--pr)] transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ width: `${completion}%` }}
            />
          </div>
          <p className="m-0 mb-[12px] text-[13px] text-[var(--mu)]">
            {state.essays.length} essays · {state.referees.length} referees · {state.awards.length} awards
          </p>
          <button
            type="button"
            onClick={onOpenProfile}
            className="min-h-[40px] w-full cursor-pointer rounded-[12px] border border-[var(--bd)] bg-transparent px-[12px] py-[8px] text-[13px] font-semibold text-[var(--tx)] transition-colors hover:bg-[var(--s2)]/70"
          >
            Open profile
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

  return (
    <>
      <article className="vigil-card anim-card-swap mb-[12px] rounded-[24px] p-[20px] sm:p-[24px]">
        {/* Unboxed Header Kicker + Score */}
        <div className="flex items-start justify-between gap-[12px]">
          <p
            className={`m-0 pt-[3px] text-[12.5px] font-semibold leading-[1.35] ${
              isStretch ? 'text-[var(--stretch-tx)]' : 'text-[var(--pr)]'
            }`}
          >
            {kickerParts.join(' · ')}
          </p>
          <div className="font-display tabular-nums shrink-0 text-[26px] font-bold leading-none text-[var(--pr)]">
            {Number(item.match) || 0}
            <span className="ml-[1px] text-[12px] font-medium text-[var(--mu)]">%</span>
          </div>
        </div>

        {/* Title & Source */}
        <h2 className="font-display mt-[10px] mb-[4px] text-[23px] font-bold leading-[1.18] text-[var(--tx)] sm:text-[26px]">
          {item.title}
        </h2>
        <div className="flex flex-wrap items-center gap-x-[8px] gap-y-[2px] text-[14px] text-[var(--mu)]">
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

        {/* Calm Key Facts Row */}
        <div className="my-[18px] grid grid-cols-2 gap-[10px]">
          <div className="rounded-[14px] bg-[var(--bg)] px-[14px] py-[11px]">
            <div className="text-[11.5px] text-[var(--mu)]">Value</div>
            <div className="mt-[2px] text-[14.5px] font-semibold text-[var(--tx)]">
              {item.amount || 'See site'}
            </div>
          </div>

          <div className="rounded-[14px] bg-[var(--bg)] px-[14px] py-[11px]">
            <div className="text-[11.5px] text-[var(--mu)]">Deadline</div>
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

          <div className="rounded-[14px] bg-[var(--bg)] px-[14px] py-[11px]">
            <div className="text-[11.5px] text-[var(--mu)]">Time needed</div>
            <div className="tabular-nums mt-[2px] text-[14.5px] font-semibold text-[var(--tx)]">
              {Number(item.minutes) || 15} min
            </div>
          </div>

          <div className="rounded-[14px] bg-[var(--bg)] px-[14px] py-[11px]">
            <div className="text-[11.5px] text-[var(--mu)]">Still needed</div>
            <div className="tabular-nums mt-[2px] text-[14.5px] font-semibold text-[var(--tx)]">
              {missing.length ? `${missing.length} item${missing.length === 1 ? '' : 's'}` : 'Ready'}
            </div>
          </div>
        </div>

        {/* Fit Reasons */}
        {(item.fit || []).length > 0 && (
          <ul className="m-0 mb-[14px] flex list-none flex-col gap-[8px] p-0">
            {item.fit.slice(0, 3).map((reason, idx) => (
              <li
                key={idx}
                className="flex items-start gap-[10px] text-[14.5px] leading-[1.45] text-[var(--tx)]"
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
            className="m-0 mb-[14px] rounded-[14px] px-[13px] py-[10px] text-[13.5px] leading-[1.45]"
            style={{
              backgroundColor: 'var(--warn-bg)',
              color: 'var(--warn-tx)',
            }}
          >
            Check: {item.watch}
          </p>
        )}

        {/* Clean Unboxed Requirements Checklist */}
        {(item.req || []).length > 0 && (
          <div className="border-t border-[var(--bd)] pt-[14px]">
            <div className="mb-[8px] text-[12px] font-semibold text-[var(--mu)]">
              Requirements
            </div>
            <div className="grid grid-cols-1 gap-[6px] sm:grid-cols-2">
              {item.req.map((req) => {
                const hasIt = hasRequirement(state, item, req.k);
                return (
                  <div
                    key={req.k}
                    className={`flex items-center gap-[8px] text-[13.5px] ${
                      hasIt ? 'text-[var(--tx)]' : 'text-[var(--am)] font-medium'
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

        {/* Primary Thumb Actions */}
        <div className="mt-[20px] flex gap-[10px]">
          <button
            type="button"
            onClick={() => onSkip(item)}
            className="min-h-[50px] flex-1 cursor-pointer rounded-[14px] border-0 bg-[var(--s2)] px-[16px] py-[13px] text-[15.5px] font-semibold text-[var(--tx)] transition-all duration-150 hover:opacity-90 active:scale-[0.97]"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={() => onApply(item)}
            className="min-h-[50px] flex-[2] cursor-pointer rounded-[14px] border-0 bg-[var(--pr)] px-[16px] py-[13px] text-[15.5px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.97]"
          >
            Prepare application
          </button>
        </div>
      </article>

      {/* Calm Secondary Controls Row */}
      <div className="flex items-center justify-center gap-[6px]">
        {waitingAfter > 0 && (
          <button
            type="button"
            onClick={onOpenQueue}
            className="tabular-nums min-h-[44px] cursor-pointer rounded-[12px] border-0 bg-transparent px-[12px] py-[8px] text-[13.5px] font-semibold text-[var(--pr)] transition-colors hover:bg-[var(--pl)]/50 active:scale-[0.97] lg:hidden"
          >
            {waitingAfter} more waiting
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={onScan}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-[6px] rounded-[12px] border-0 bg-transparent px-[12px] py-[8px] text-[13.5px] font-medium text-[var(--mu)] transition-colors hover:bg-[var(--s2)]/70 hover:text-[var(--tx)] active:scale-[0.97] disabled:opacity-50"
        >
          <RefreshCw className={`h-[14px] w-[14px] ${busy ? 'animate-spin' : ''}`} />
          {busy ? 'Searching…' : 'Search for more'}
        </button>
      </div>
    </>
  );
}
