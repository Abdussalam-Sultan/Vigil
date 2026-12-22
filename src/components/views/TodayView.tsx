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
    <div className="anim-fade-up lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-[22px]">
      {/* Left / Main Focus Column */}
      <div className="min-w-0">
        {/* Teal Gradient Hero Banner */}
        <div
          className="mb-[16px] flex items-center gap-[16px] rounded-[28px] p-[20px] text-white"
          style={{ background: 'linear-gradient(135deg, var(--h1), var(--h2))' }}
        >
          <ProgressRing done={done} cap={state.cap} />
          <div className="min-w-0 flex-1">
            <h1 className="font-display mb-[4px] text-[26px] font-bold leading-[1.15] text-white">
              {greeting}
            </h1>
            <p className="m-0 text-[14px] text-white/85">
              {done} of {state.cap} prepared today · {waiting.length} waiting
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddUrl}
            className="hidden sm:inline-flex cursor-pointer whitespace-nowrap shrink-0 items-center rounded-[12px] border border-white/25 bg-white/15 px-[12px] py-[8px] text-[13px] font-semibold text-white transition-all duration-150 hover:bg-white/25 active:scale-[0.96]"
          >
            + Add link
          </button>
        </div>

        {/* Main Match Card or Caught-Up State */}
        {!current ? (
          <div className="vigil-card mb-[14px] rounded-[26px] px-[20px] py-[32px] text-center text-[var(--mu)]">
            <h2 className="font-display mt-[4px] mb-[6px] text-[24px] font-bold text-[var(--tx)]">
              {busy ? 'Searching now…' : 'You’re all caught up'}
            </h2>
            <p className="m-0 text-[15px]">
              {busy
                ? 'New matches will appear here.'
                : `Next automatic search: tomorrow at ${state.time} while Vigil is open.`}
            </p>
            <div className="mt-[20px] flex flex-col gap-[10px] sm:flex-row sm:justify-center">
              <button
                type="button"
                disabled={busy}
                onClick={onScan}
                className="flex-1 cursor-pointer rounded-[16px] border-0 bg-[var(--pr)] p-[15px] text-center text-[16px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? 'Searching…' : 'Search now'}
              </button>
              <button
                type="button"
                onClick={onOpenAddUrl}
                className="flex-1 cursor-pointer rounded-[16px] border-0 bg-[var(--s2)] p-[15px] text-center text-[16px] font-semibold text-[var(--tx)] transition-all duration-150 hover:opacity-90 active:scale-[0.97]"
              >
                + Add from link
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
            onOpenAddUrl={onOpenAddUrl}
          />
        )}

        {/* Mobile Profile Completion Nudge */}
        {completion < 70 && (
          <div className="vigil-card mt-[14px] rounded-[26px] px-[16px] py-[14px] lg:hidden">
            <div className="flex items-center gap-[12px]">
              <div className="min-w-0 flex-1">
                <b className="block text-[15px] font-semibold text-[var(--tx)]">
                  Your profile is {completion}% complete
                </b>
                <div className="mt-[8px] mb-[4px] h-[8px] overflow-hidden rounded-[9px] bg-[var(--s2)]">
                  <i
                    className="block h-full rounded-[9px] bg-[var(--pr)] transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                    style={{ width: `${completion}%` }}
                  />
                </div>
                <span className="text-[13.5px] text-[var(--mu)]">
                  More detail means better matches and statements.
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenProfile}
                className="shrink-0 cursor-pointer rounded-[16px] border-0 bg-[var(--s2)] px-[16px] py-[10px] text-[14px] font-semibold text-[var(--tx)] transition-all duration-150 hover:opacity-90 active:scale-[0.96]"
              >
                Add
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Desktop Companion Rail (Waiting Queue + Profile Meter) */}
      <aside className="hidden lg:flex lg:flex-col lg:gap-[14px]">
        <div className="vigil-card rounded-[26px] p-[18px]">
          <div className="mb-[12px] flex items-center justify-between gap-[8px]">
            <h3 className="font-display text-[17px] font-bold text-[var(--tx)]">
              Up next
            </h3>
            <span className="tabular-nums text-[12.5px] font-medium text-[var(--mu)]">
              {upNext.length} waiting
            </span>
          </div>

          {upNext.length === 0 ? (
            <p className="m-0 text-[13.5px] text-[var(--mu)]">
              No extra matches queued. Search for more or paste a scholarship link.
            </p>
          ) : (
            <div className="flex flex-col gap-[8px]">
              {upNext.slice(0, 5).map((item) => {
                const d = daysUntil(item.deadline);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onBringToFront(item.id)}
                    className="w-full cursor-pointer rounded-[16px] border border-[var(--bd)] bg-[var(--bg)] p-[12px] text-left transition-all duration-150 hover:border-[var(--pr)]/60 hover:bg-[var(--pl)]/25 active:scale-[0.98]"
                  >
                    <div className="flex items-start justify-between gap-[8px]">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-semibold text-[var(--tx)]">
                          {item.title}
                        </div>
                        <div className="mt-[2px] truncate text-[12.5px] text-[var(--mu)]">
                          {item.provider}
                          {d !== null && d >= 0 ? ` · ${d}d left` : ''}
                        </div>
                      </div>
                      <span className="font-display tabular-nums shrink-0 text-[14px] font-bold text-[var(--pr)]">
                        {Number(item.match) || 0}%
                      </span>
                    </div>
                  </button>
                );
              })}
              {upNext.length > 5 && (
                <button
                  type="button"
                  onClick={onOpenQueue}
                  className="cursor-pointer border-0 bg-transparent py-[6px] text-center text-[13px] font-semibold text-[var(--pr)] underline hover:opacity-80"
                >
                  View all {upNext.length} waiting
                </button>
              )}
            </div>
          )}

          <div className="mt-[12px] flex gap-[8px]">
            <button
              type="button"
              onClick={onOpenAddUrl}
              className="flex-1 cursor-pointer rounded-[14px] border-0 bg-[var(--s2)] px-[12px] py-[10px] text-[13px] font-semibold text-[var(--tx)] transition-all duration-150 hover:opacity-90 active:scale-[0.97]"
            >
              + Add link
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onScan}
              className="flex-1 cursor-pointer rounded-[14px] border-0 bg-[var(--pl)] px-[12px] py-[10px] text-[13px] font-semibold text-[var(--pr)] transition-all duration-150 hover:opacity-90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? 'Searching…' : 'Search'}
            </button>
          </div>
        </div>

        {/* Desktop Profile Readiness Card */}
        <div className="vigil-card rounded-[26px] p-[18px]">
          <div className="flex items-center justify-between gap-[8px]">
            <b className="text-[14.5px] font-semibold text-[var(--tx)]">
              Profile &amp; vault
            </b>
            <span className="tabular-nums text-[13px] font-semibold text-[var(--pr)]">
              {completion}%
            </span>
          </div>
          <div className="mt-[8px] mb-[8px] h-[8px] overflow-hidden rounded-[9px] bg-[var(--s2)]">
            <i
              className="block h-full rounded-[9px] bg-[var(--pr)] transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ width: `${completion}%` }}
            />
          </div>
          <p className="m-0 mb-[12px] text-[13px] text-[var(--mu)]">
            {state.essays.length} essay{state.essays.length === 1 ? '' : 's'} ·{' '}
            {state.referees.length} referee{state.referees.length === 1 ? '' : 's'} ·{' '}
            {state.awards.length} award{state.awards.length === 1 ? '' : 's'}
          </p>
          <button
            type="button"
            onClick={onOpenProfile}
            className="w-full cursor-pointer rounded-[14px] border-[1.5px] border-[var(--bd)] bg-transparent px-[12px] py-[9px] text-[13.5px] font-semibold text-[var(--tx)] transition-all duration-150 hover:bg-[var(--s2)] active:scale-[0.97]"
          >
            Edit profile &amp; vault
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
  onOpenAddUrl: () => void;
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
  onOpenAddUrl,
}: MatchCardProps) {
  const days = daysUntil(item.deadline);
  const missing = missingRequirements(state, item);
  const isUrgent = days !== null && days <= 14;
  const isStretch = item.tier === 'stretch';

  return (
    <>
      <article className="vigil-card anim-card-swap mb-[14px] rounded-[26px] p-[20px]">
        <div className="flex items-center justify-between gap-[8px]">
          <div className="flex flex-wrap items-center gap-[8px]">
            <span
              className="rounded-full px-[10px] py-[4px] text-[12px] font-semibold whitespace-nowrap shrink-0"
              style={{
                backgroundColor: isStretch ? 'var(--stretch-bg)' : 'var(--pl)',
                color: isStretch ? 'var(--stretch-tx)' : 'var(--pr)',
              }}
            >
              {TIER_LABELS[item.tier] || 'Match'}
            </span>
            <span className="text-[12px] font-medium text-[var(--mu)]">
              {[
                item.category,
                item.isOfficialSource ? 'Official source' : item.isCustom ? 'Added by you' : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
          <div className="font-display tabular-nums text-[30px] font-bold leading-none text-[var(--pr)]">
            {Number(item.match) || 0}
            <small className="ml-[2px] text-[12px] font-medium text-[var(--mu)]">
              % fit
            </small>
          </div>
        </div>

        <h2 className="font-display mt-[12px] mb-[4px] text-[24px] font-bold text-[var(--tx)]">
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
                className="font-medium text-[var(--pr)] underline underline-offset-2 hover:opacity-80"
              >
                Original announcement
              </a>
            </>
          )}
        </div>

        {/* 2×2 Facts Grid */}
        <div className="my-[16px] grid grid-cols-2 gap-[10px]">
          <div className="rounded-[16px] bg-[var(--bg)] px-[13px] py-[11px]">
            <b className="block text-[15px] font-semibold text-[var(--tx)]">
              {item.amount || 'See site'}
            </b>
            <span className="text-[12px] text-[var(--mu)]">Value</span>
          </div>

          <div className="rounded-[16px] bg-[var(--bg)] px-[13px] py-[11px]">
            <b
              className={`block tabular-nums text-[15px] font-semibold ${
                isUrgent ? 'text-[var(--rd)]' : 'text-[var(--tx)]'
              }`}
            >
              {days === null
                ? item.deadline || 'Check site'
                : days < 0
                  ? 'Closed'
                  : `${days} days left`}
            </b>
            <span className="text-[12px] text-[var(--mu)]">Deadline</span>
          </div>

          <div className="rounded-[16px] bg-[var(--bg)] px-[13px] py-[11px]">
            <b className="block tabular-nums text-[15px] font-semibold text-[var(--tx)]">
              {Number(item.minutes) || 15} min
            </b>
            <span className="text-[12px] text-[var(--mu)]">Your time needed</span>
          </div>

          <div className="rounded-[16px] bg-[var(--bg)] px-[13px] py-[11px]">
            <b className="block tabular-nums text-[15px] font-semibold text-[var(--tx)]">
              {missing.length ? `${missing.length} to provide` : 'Nothing needed'}
            </b>
            <span className="text-[12px] text-[var(--mu)]">Info from you</span>
          </div>
        </div>

        {/* Fit Reasons */}
        <ul className="m-0 mb-[12px] list-none p-0">
          {(item.fit || []).slice(0, 3).map((reason, idx) => (
            <li
              key={idx}
              className="relative py-[4px] pl-[26px] text-[14.5px] text-[var(--tx)]"
            >
              <span
                aria-hidden="true"
                className="absolute top-[5px] left-0 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[var(--pl)] text-[11px] font-bold text-[var(--pr)]"
              >
                ✓
              </span>
              {reason}
            </li>
          ))}
        </ul>

        {/* Eligibility Warning */}
        {item.watch && (
          <div
            className="mb-[12px] rounded-[14px] px-[12px] py-[10px] text-[13.5px]"
            style={{
              backgroundColor: 'var(--warn-bg)',
              color: 'var(--warn-tx)',
            }}
          >
            Check eligibility: {item.watch}
          </div>
        )}

        {/* Requirements */}
        {(item.req || []).length > 0 && (
          <div className="mt-[4px]">
            <div className="mb-[6px] text-[12px] font-semibold text-[var(--mu)]">
              Requirements
            </div>
            <div className="flex flex-wrap gap-[7px]">
              {item.req.map((req) => {
                const hasIt = hasRequirement(state, item, req.k);
                return (
                  <span
                    key={req.k}
                    className={`rounded-[12px] border-[1.5px] px-[10px] py-[4px] text-[12px] leading-[1.35] ${
                      hasIt
                        ? 'border-[var(--bd)] bg-[var(--s)] text-[var(--tx)]'
                        : 'border-[var(--am)] bg-[var(--s)] text-[var(--am)]'
                    }`}
                  >
                    {hasIt ? '✓ ' : ''}
                    {req.l}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* Primary Action Buttons */}
        <div className="mt-[16px] flex gap-[10px]">
          <button
            type="button"
            onClick={() => onSkip(item)}
            className="flex-1 cursor-pointer rounded-[16px] border-0 bg-[var(--s2)] p-[15px] text-center text-[16px] font-semibold text-[var(--tx)] transition-all duration-150 hover:opacity-90 active:scale-[0.97]"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={() => onApply(item)}
            className="flex-[2] cursor-pointer rounded-[16px] border-0 bg-[var(--pr)] p-[15px] text-center text-[16px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.97]"
          >
            Apply for me
          </button>
        </div>
      </article>

      {/* Queue, Add Link, and Search Row */}
      <div className="flex flex-wrap items-center justify-center gap-x-[10px] gap-y-[2px] text-[14px]">
        {waitingAfter > 0 && (
          <button
            type="button"
            onClick={onOpenQueue}
            className="tabular-nums cursor-pointer border-0 bg-transparent p-[6px] text-[13px] font-medium text-[var(--pr)] underline transition-opacity hover:opacity-80"
          >
            {waitingAfter} more waiting
          </button>
        )}
        <button
          type="button"
          onClick={onOpenAddUrl}
          className="sm:hidden cursor-pointer border-0 bg-transparent p-[6px] text-[13px] text-[var(--mu)] underline transition-colors hover:text-[var(--tx)]"
        >
          Add from link
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onScan}
          className="cursor-pointer border-0 bg-transparent p-[6px] text-[13px] text-[var(--mu)] underline transition-colors hover:text-[var(--tx)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? 'Searching…' : 'Search for more'}
        </button>
      </div>
    </>
  );
}
