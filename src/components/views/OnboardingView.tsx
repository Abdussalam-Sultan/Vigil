import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  BellRing,
  Briefcase,
  Building2,
  Check,
  Code2,
  Coins,
  Compass,
  FlaskConical,
  GitBranch,
  GraduationCap,
  Laptop,
  Rocket,
  Trophy,
  Wrench,
} from 'lucide-react';
import searchingIllustration from '../../assets/images/onboarding_searching_1798481063498.jpg';
import welcomeIllustration from '../../assets/images/onboarding_welcome_1798481063461.jpg';
import {
  DESTINATIONS,
  DOMAINS,
  KINDS,
  LEVELS,
  WORK_MODE_OPTIONS,
} from '../../constants/vigil';
import type { OnboardingStep, VigilState, WorkModePref } from '../../types/vigil';
import { ChipGroup } from '../ui/ChipGroup';
import { ClearableInput } from '../ui/ClearableInput';
import { Stepper } from '../ui/Stepper';
import { ToggleSwitch } from '../ui/ToggleSwitch';

interface OnboardingViewProps {
  state: VigilState;
  scanMessage: string;
  onUpdateProfile: (key: string, value: string) => void;
  onUpdateQuery: (value: string) => void;
  onToggleMulti: (field: 'kinds' | 'dest' | 'domains', value: string) => void;
  onSetLevel: (level: string) => void;
  onSetWorkMode: (mode: WorkModePref) => void;
  onToggleAutoSearch: (enabled: boolean) => void;
  onToggleAutoApplyOnDiscover: (enabled: boolean) => void;
  onSetAutoApplyMode: (mode: 'fill_and_review' | 'submit_approved') => void;
  onSetCap: (cap: number) => void;
  onSetTime: (time: string) => void;
  onToggleNotif: () => void;
  onGoStep: (step: OnboardingStep) => void;
  onStartSearching: () => void;
}

const STEPS: Array<{ index: 0 | 1 | 2; title: string; subtitle: string }> = [
  { index: 0, title: 'About you', subtitle: 'Name, school, and course' },
  { index: 1, title: 'What to find', subtitle: 'Types, fields, and regions' },
  { index: 2, title: 'Routine', subtitle: 'Daily pace and automation' },
];

const KIND_ICONS: Record<string, React.ReactNode> = {
  Scholarships: <GraduationCap className="h-[14px] w-[14px]" strokeWidth={2} />,
  Internships: <Briefcase className="h-[14px] w-[14px]" strokeWidth={2} />,
  'SIWES placements': <Building2 className="h-[14px] w-[14px]" strokeWidth={2} />,
  Fellowships: <Award className="h-[14px] w-[14px]" strokeWidth={2} />,
  Grants: <Coins className="h-[14px] w-[14px]" strokeWidth={2} />,
  Competitions: <Trophy className="h-[14px] w-[14px]" strokeWidth={2} />,
  Hackathons: <Code2 className="h-[14px] w-[14px]" strokeWidth={2} />,
  'Open-source stipends': <GitBranch className="h-[14px] w-[14px]" strokeWidth={2} />,
  Apprenticeships: <Wrench className="h-[14px] w-[14px]" strokeWidth={2} />,
  'Startup programs': <Rocket className="h-[14px] w-[14px]" strokeWidth={2} />,
  'Graduate programmes': <Compass className="h-[14px] w-[14px]" strokeWidth={2} />,
  'Entry-level jobs': <Laptop className="h-[14px] w-[14px]" strokeWidth={2} />,
  'Research opportunities': <FlaskConical className="h-[14px] w-[14px]" strokeWidth={2} />,
};

function BrandBadge() {
  return (
    <div className="font-display inline-flex items-center gap-[9px] text-[20px] font-bold tracking-[-0.03em] text-[var(--tx)]">
      <span
        aria-hidden="true"
        className="flex h-[32px] w-[32px] items-center justify-center rounded-[11px] bg-[var(--pr)] text-[var(--pt)] shadow-xs"
      >
        <Compass className="h-[18px] w-[18px]" strokeWidth={2.2} />
      </span>
      <span>Vigil</span>
    </div>
  );
}

function StepTabs({
  step,
  onGoStep,
}: {
  step: number;
  onGoStep: (step: OnboardingStep) => void;
}) {
  return (
    <nav
      aria-label={`Step ${step + 1} of 3`}
      className="mb-[24px] flex items-center gap-[6px] overflow-x-auto no-scrollbar rounded-full border border-[var(--bd)] bg-[var(--s2)]/70 p-[4px]"
    >
      {STEPS.map(({ index, title }) => {
        const isCurrent = index === step;
        const isDone = index < step;
        return (
          <button
            key={index}
            type="button"
            onClick={() => onGoStep(index)}
            aria-current={isCurrent ? 'step' : undefined}
            className={`vigil-press flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-full border-0 px-[10px] text-[12.5px] whitespace-nowrap shrink-0 transition-all duration-150 ${
              isCurrent
                ? 'bg-[var(--s)] font-semibold text-[var(--tx)] shadow-xs'
                : isDone
                  ? 'bg-transparent font-medium text-[var(--pr)] hover:bg-[var(--s)]/60'
                  : 'bg-transparent font-medium text-[var(--mu)] hover:text-[var(--tx)]'
            }`}
          >
            <span
              className={`flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                isCurrent
                  ? 'bg-[var(--pr)] text-[var(--pt)]'
                  : isDone
                    ? 'bg-[var(--pl)] text-[var(--pr)]'
                    : 'bg-[var(--bd)]/80 text-[var(--mu)]'
              }`}
            >
              {isDone ? <Check className="h-[11.5px] w-[11.5px]" strokeWidth={2.8} /> : index + 1}
            </span>
            <span>{title}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function OnboardingView({
  state,
  scanMessage,
  onUpdateProfile,
  onUpdateQuery,
  onToggleMulti,
  onSetLevel,
  onSetWorkMode,
  onToggleAutoSearch,
  onToggleAutoApplyOnDiscover,
  onSetAutoApplyMode,
  onSetCap,
  onSetTime,
  onToggleNotif,
  onGoStep,
  onStartSearching,
}: OnboardingViewProps) {
  const [welcomeImgFailed, setWelcomeImgFailed] = useState(false);
  const [searchingImgFailed, setSearchingImgFailed] = useState(false);

  const firstName = (state.p.name || '').trim().split(/\s+/)[0] || '';
  const coursePreview = (state.p.course || '').trim();
  const stepIndex = state.ob === 1 || state.ob === 2 ? state.ob : 0;

  if (state.ob === -1) {
    return (
      <div className="mx-auto flex w-full max-w-[520px] flex-col items-center py-[36px] lg:py-[16px]">
        <div className="vigil-card w-full rounded-[28px] px-[26px] py-[40px] text-center sm:px-[40px] anim-fade-up">
          <div className="mx-auto mb-[22px] flex h-[168px] w-[168px] items-center justify-center rounded-full bg-[var(--pl)]/70 p-[12px]">
            {!searchingImgFailed ? (
              <img
                src={searchingIllustration}
                alt="Compass illustration scanning for opportunities"
                referrerPolicy="no-referrer"
                onError={() => setSearchingImgFailed(true)}
                className="anim-float h-full w-full rounded-full object-cover shadow-sm"
              />
            ) : (
              <div className="anim-float flex h-[120px] w-[120px] items-center justify-center rounded-full bg-[var(--s)] text-[var(--pr)] shadow-sm">
                <Compass className="h-[54px] w-[54px]" strokeWidth={1.6} />
              </div>
            )}
          </div>

          <h1 className="font-display mb-[8px] text-[28px] font-bold tracking-[-0.025em] text-[var(--tx)] sm:text-[32px]">
            Finding your best matches
          </h1>
          <p className="mx-auto m-0 max-w-[360px] text-[15px] leading-[1.55] text-[var(--mu)] transition-opacity duration-300">
            {scanMessage}
          </p>

          <ul className="mx-auto mt-[28px] flex max-w-[320px] flex-col gap-[10px] rounded-[20px] bg-[var(--s2)]/70 p-[16px] text-left">
            {[
              { label: 'Checking official feeds & boards', done: true },
              { label: 'Filtering out off-field listings', done: true },
              { label: 'Scoring fit against your profile', active: true },
            ].map((row) => (
              <li
                key={row.label}
                className="flex items-center gap-[10px] text-[13.5px] font-medium text-[var(--tx)]"
              >
                <span
                  className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full ${
                    row.done
                      ? 'bg-[var(--pr)] text-[var(--pt)]'
                      : 'bg-[var(--sun-bg)] text-[var(--sun)]'
                  }`}
                >
                  {row.done ? (
                    <Check className="h-[12px] w-[12px]" strokeWidth={2.8} />
                  ) : (
                    <Compass className="h-[12.5px] w-[12.5px] animate-spin" strokeWidth={2.2} />
                  )}
                </span>
                <span className={row.active ? 'text-[var(--tx)]' : 'text-[var(--mu)]'}>
                  {row.label}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full py-[10px] lg:py-0">
      {/* Compact mobile brand + illustration header */}
      <div className="mb-[18px] lg:hidden">
        <div className="mb-[14px] flex items-center justify-between">
          <BrandBadge />
          <span className="text-[12.5px] font-medium text-[var(--mu)] tabular-nums">
            Step {stepIndex + 1} of 3
          </span>
        </div>
        {stepIndex === 0 && (
          <div
            className="overflow-hidden rounded-[22px] border border-[var(--card-bd)] p-[10px]"
            style={{ background: 'var(--hero-tint)' }}
          >
            {!welcomeImgFailed ? (
              <img
                src={welcomeIllustration}
                alt="Sunlit student desk with laptop, notebook, and opportunity postcards"
                referrerPolicy="no-referrer"
                onError={() => setWelcomeImgFailed(true)}
                className="aspect-[16/9] w-full rounded-[15px] object-cover"
              />
            ) : (
              <div className="flex aspect-[16/9] w-full items-center justify-center rounded-[15px] bg-[var(--pl)]/60 text-[var(--pr)]">
                <Compass className="h-[44px] w-[44px]" strokeWidth={1.6} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Responsive split layout on desktop */}
      <div className="lg:grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.08fr)] lg:items-stretch lg:gap-[28px]">
        {/* Left warm welcome showcase (desktop) */}
        <aside
          className="hidden flex-col justify-between rounded-[28px] border border-[var(--card-bd)] p-[30px] lg:flex"
          style={{ background: 'var(--hero-tint)', boxShadow: 'var(--sh)' }}
        >
          <div>
            <BrandBadge />

            <div className="mt-[22px] overflow-hidden rounded-[20px] border border-white/60 bg-[var(--s)]/60 p-[8px] shadow-xs dark:border-white/10">
              {!welcomeImgFailed ? (
                <img
                  src={welcomeIllustration}
                  alt="Sunlit student desk with laptop, notebook, plant, and opportunity postcards"
                  referrerPolicy="no-referrer"
                  onError={() => setWelcomeImgFailed(true)}
                  className="aspect-[4/3] w-full rounded-[14px] object-cover"
                />
              ) : (
                <div className="flex aspect-[4/3] w-full items-center justify-center rounded-[14px] bg-[var(--pl)] text-[var(--pr)]">
                  <Compass className="h-[56px] w-[56px]" strokeWidth={1.6} />
                </div>
              )}
            </div>

            <h2 className="font-display mt-[24px] text-[28px] font-bold leading-[1.15] tracking-[-0.025em] text-[var(--tx)]">
              Opportunities, without the busywork.
            </h2>
            <p className="mt-[10px] m-0 text-[14.5px] leading-[1.55] text-[var(--mu)]">
              Tell us a little about you once. Vigil finds verified roles that match your field and prepares tailored applications for you.
            </p>
          </div>

          <ol className="mt-[26px] flex flex-col gap-[10px] p-0 list-none">
            {STEPS.map(({ index, title, subtitle }) => {
              const isCurrent = index === stepIndex;
              const isDone = index < stepIndex;
              return (
                <li key={index}>
                  <button
                    type="button"
                    onClick={() => onGoStep(index)}
                    className={`vigil-press flex w-full cursor-pointer items-center gap-[12px] rounded-[16px] border px-[14px] py-[11px] text-left transition-all ${
                      isCurrent
                        ? 'border-[var(--pr)]/25 bg-[var(--s)] shadow-xs'
                        : 'border-transparent bg-transparent hover:bg-[var(--s)]/55'
                    }`}
                  >
                    <span
                      className={`flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full text-[12.5px] font-bold ${
                        isDone
                          ? 'bg-[var(--pr)] text-[var(--pt)]'
                          : isCurrent
                            ? 'bg-[var(--pl)] text-[var(--pr)]'
                            : 'bg-[var(--s)]/80 text-[var(--mu)]'
                      }`}
                    >
                      {isDone ? (
                        <Check className="h-[14px] w-[14px]" strokeWidth={2.7} />
                      ) : (
                        index + 1
                      )}
                    </span>
                    <span className="min-w-0">
                      <span
                        className={`block text-[14px] leading-[1.25] ${
                          isCurrent || isDone
                            ? 'font-semibold text-[var(--tx)]'
                            : 'font-medium text-[var(--mu)]'
                        }`}
                      >
                        {title}
                      </span>
                      <span className="block text-[12px] text-[var(--mu)]">{subtitle}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>

        {/* Right interactive setup card */}
        <section className="vigil-card flex flex-col rounded-[26px] p-[22px] sm:p-[30px] lg:rounded-[28px] lg:p-[34px]">
          <StepTabs step={stepIndex} onGoStep={onGoStep} />

          {stepIndex === 0 && (
            <div key="ob-0" className="flex flex-1 flex-col anim-fade-up">
              <h1 className="font-display mb-[6px] text-[28px] font-bold tracking-[-0.025em] text-[var(--tx)] sm:text-[31px]">
                {firstName ? `Hi, ${firstName}` : 'Let’s set you up'}
              </h1>
              <p className="mb-[22px] text-[14.5px] leading-[1.5] text-[var(--mu)]">
                {coursePreview
                  ? `Setting up smart matches for ${coursePreview}.`
                  : 'Takes about two minutes — we reuse these details across applications.'}
              </p>

              <div className="flex flex-col gap-[16px]">
                <div>
                  <label className="mb-[6px] block text-[13px] font-semibold text-[var(--tx)]">
                    Full name
                  </label>
                  <ClearableInput
                    value={state.p.name || ''}
                    onChange={(v) => onUpdateProfile('name', v)}
                    placeholder="As on your documents"
                    autoComplete="name"
                  />
                </div>

                <div className="grid grid-cols-1 gap-[16px] sm:grid-cols-2">
                  <div>
                    <label className="mb-[6px] block text-[13px] font-semibold text-[var(--tx)]">
                      Email
                    </label>
                    <ClearableInput
                      type="email"
                      value={state.p.email || ''}
                      onChange={(v) => onUpdateProfile('email', v)}
                      placeholder="you@example.com"
                    />
                  </div>
                  <div>
                    <label className="mb-[6px] block text-[13px] font-semibold text-[var(--tx)]">
                      Country of residence
                    </label>
                    <ClearableInput
                      value={state.p.country || ''}
                      onChange={(v) => onUpdateProfile('country', v)}
                      placeholder="e.g. Nigeria"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-[16px] sm:grid-cols-2">
                  <div>
                    <label className="mb-[6px] block text-[13px] font-semibold text-[var(--tx)]">
                      University or school
                    </label>
                    <ClearableInput
                      value={state.p.school || ''}
                      onChange={(v) => onUpdateProfile('school', v)}
                      placeholder="Where you study"
                    />
                  </div>
                  <div>
                    <label className="mb-[6px] block text-[13px] font-semibold text-[var(--tx)]">
                      Course and year
                    </label>
                    <ClearableInput
                      value={state.p.course || ''}
                      onChange={(v) => onUpdateProfile('course', v)}
                      placeholder="e.g. Computer Engineering, 300L"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-auto pt-[28px]">
                <button
                  type="button"
                  onClick={() => onGoStep(1)}
                  className="vigil-press flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-[8px] rounded-full border-0 bg-[var(--pr)] px-[22px] text-[15px] font-semibold text-[var(--pt)] shadow-xs hover:opacity-92"
                >
                  <span>Continue</span>
                  <ArrowRight className="h-[17px] w-[17px]" strokeWidth={2.2} />
                </button>
              </div>
            </div>
          )}

          {stepIndex === 1 && (
            <div key="ob-1" className="flex flex-1 flex-col anim-fade-up">
              <h1 className="font-display mb-[6px] text-[28px] font-bold tracking-[-0.025em] text-[var(--tx)] sm:text-[31px]">
                What should I look for?
              </h1>
              <p className="mb-[20px] text-[14.5px] leading-[1.5] text-[var(--mu)]">
                Pick what excites you — you can tweak these anytime in Search or Profile.
              </p>

              <div className="flex flex-col gap-[18px]">
                <div>
                  <label className="mb-[8px] block text-[13px] font-semibold text-[var(--tx)]">
                    Opportunity types
                  </label>
                  <ChipGroup
                    options={KINDS}
                    selected={state.kinds}
                    multi
                    icons={KIND_ICONS}
                    onToggle={(v) => onToggleMulti('kinds', v)}
                  />
                </div>

                <div>
                  <div className="mb-[8px] flex items-center justify-between gap-[8px]">
                    <label className="text-[13px] font-semibold text-[var(--tx)]">
                      Fields & disciplines
                    </label>
                    {(state.domains || []).length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          (state.domains || []).forEach((d) => onToggleMulti('domains', d));
                        }}
                        className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-semibold text-[var(--pr)] hover:underline"
                      >
                        Clear ({(state.domains || []).length})
                      </button>
                    ) : (
                      <span className="text-[12px] font-medium text-[var(--mu)]">
                        Auto-matching your course
                      </span>
                    )}
                  </div>
                  <ChipGroup
                    options={DOMAINS}
                    selected={state.domains || []}
                    multi
                    onToggle={(v) => onToggleMulti('domains', v)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-[16px] sm:grid-cols-2">
                  <div>
                    <label className="mb-[8px] block text-[13px] font-semibold text-[var(--tx)]">
                      Study level
                    </label>
                    <ChipGroup options={LEVELS} selected={state.level} onToggle={onSetLevel} />
                  </div>
                  <div>
                    <label className="mb-[8px] block text-[13px] font-semibold text-[var(--tx)]">
                      Work mode
                    </label>
                    <div className="flex flex-wrap gap-[8px]">
                      {WORK_MODE_OPTIONS.map((opt) => {
                        const active = (state.workMode || 'any') === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onSetWorkMode(opt.key)}
                            className={`vigil-press min-h-[38px] cursor-pointer rounded-full border px-[14px] py-[6px] text-[13.5px] whitespace-nowrap shrink-0 transition-all duration-150 ${
                              active
                                ? 'border-[var(--pr)] bg-[var(--pr)] font-semibold text-[var(--pt)] shadow-xs'
                                : 'border-[var(--bd)] bg-[var(--s)] font-medium text-[var(--tx)] hover:border-[var(--pr)]/45 hover:bg-[var(--pl)]/55'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-[8px] block text-[13px] font-semibold text-[var(--tx)]">
                    Where
                  </label>
                  <ChipGroup
                    options={DESTINATIONS}
                    selected={state.dest}
                    multi
                    onToggle={(v) => onToggleMulti('dest', v)}
                  />
                </div>

                <div>
                  <label className="mb-[6px] block text-[13px] font-semibold text-[var(--tx)]">
                    Anything specific? <span className="font-normal text-[var(--mu)]">(optional)</span>
                  </label>
                  <ClearableInput
                    multiline
                    minHeight={76}
                    value={state.q}
                    onChange={onUpdateQuery}
                    placeholder="e.g. fully funded, AI or embedded systems, no application fee"
                  />
                </div>
              </div>

              <div className="mt-auto flex gap-[10px] pt-[26px]">
                <button
                  type="button"
                  onClick={() => onGoStep(0)}
                  className="vigil-press flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-full border border-[var(--bd)] bg-[var(--s)] px-[16px] text-[14.5px] font-semibold text-[var(--tx)] hover:bg-[var(--s2)]"
                >
                  <ArrowLeft className="h-[16px] w-[16px]" strokeWidth={2.2} />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={() => onGoStep(2)}
                  className="vigil-press flex min-h-[48px] flex-[2] cursor-pointer items-center justify-center gap-[8px] rounded-full border-0 bg-[var(--pr)] px-[22px] text-[15px] font-semibold text-[var(--pt)] shadow-xs hover:opacity-92"
                >
                  <span>Continue</span>
                  <ArrowRight className="h-[17px] w-[17px]" strokeWidth={2.2} />
                </button>
              </div>
            </div>
          )}

          {stepIndex === 2 && (
            <div key="ob-2" className="flex flex-1 flex-col anim-fade-up">
              <h1 className="font-display mb-[6px] text-[28px] font-bold tracking-[-0.025em] text-[var(--tx)] sm:text-[31px]">
                Your daily routine
              </h1>
              <p className="mb-[22px] text-[14.5px] leading-[1.5] text-[var(--mu)]">
                Set a calm pace. Vigil checks in the background and keeps you in control.
              </p>

              <div className="flex flex-col gap-[16px]">
                <div className="grid grid-cols-1 gap-[16px] sm:grid-cols-2 sm:items-end">
                  <div>
                    <label className="mb-[8px] block text-[13px] font-semibold text-[var(--tx)]">
                      Applications per day
                    </label>
                    <Stepper value={state.cap} onChange={onSetCap} />
                  </div>
                  <div>
                    <label className="mb-[8px] block text-[13px] font-semibold text-[var(--tx)]">
                      Morning search time
                    </label>
                    <input
                      type="time"
                      value={state.time}
                      onChange={(e) => onSetTime(e.target.value || '08:00')}
                      className="vigil-input"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-[14px] rounded-[20px] border border-[var(--bd)] bg-[var(--s2)]/55 p-[16px] sm:p-[18px]">
                  <div
                    onClick={() => onToggleAutoSearch(state.autoSearch === false)}
                    className="flex cursor-pointer items-center justify-between gap-[14px]"
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-[var(--tx)]">
                        Auto-search in the background
                      </div>
                      <p className="mt-[2px] m-0 text-[12.5px] leading-[1.45] text-[var(--mu)]">
                        Checks every 6 hours for strong matches even while the app is closed.
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={state.autoSearch !== false}
                      onChange={onToggleAutoSearch}
                      ariaLabel="Auto-search in the background"
                    />
                  </div>

                  <div className="border-t border-[var(--bd)] pt-[14px]">
                    <div
                      onClick={() => onToggleAutoApplyOnDiscover(!state.autoApplyOnDiscover)}
                      className="flex cursor-pointer items-center justify-between gap-[14px]"
                    >
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold text-[var(--tx)]">
                          Auto-apply to strong matches
                        </div>
                        <p className="mt-[2px] m-0 text-[12.5px] leading-[1.45] text-[var(--mu)]">
                          Drafts answers and runs qualifying matches automatically. Stops on logins or CAPTCHAs.
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={Boolean(state.autoApplyOnDiscover)}
                        onChange={onToggleAutoApplyOnDiscover}
                        ariaLabel="Auto-apply to strong matches"
                      />
                    </div>

                    {state.autoApplyOnDiscover && (
                      <div className="mt-[12px] grid grid-cols-2 gap-[4px] rounded-full border border-[var(--bd)] bg-[var(--s)] p-[4px]">
                        {(
                          [
                            ['fill_and_review', 'Fill & pause'],
                            ['submit_approved', 'Auto-submit'],
                          ] as const
                        ).map(([modeKey, label]) => (
                          <button
                            key={modeKey}
                            type="button"
                            onClick={() => onSetAutoApplyMode(modeKey)}
                            className={`h-[34px] cursor-pointer rounded-full border-0 px-[10px] text-[12.5px] whitespace-nowrap transition-all ${
                              (state.autoApplyMode || 'fill_and_review') === modeKey
                                ? 'bg-[var(--pl)] font-semibold text-[var(--pr)]'
                                : 'bg-transparent font-medium text-[var(--mu)] hover:text-[var(--tx)]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={onToggleNotif}
                    className={`vigil-press flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-[8px] rounded-full border px-[18px] text-[14.5px] font-semibold transition-all ${
                      state.notif
                        ? 'border-[var(--pr)]/35 bg-[var(--pl)] text-[var(--pr)]'
                        : 'border-[var(--bd)] bg-[var(--s)] text-[var(--tx)] hover:border-[var(--pr)]/45 hover:bg-[var(--s2)]/60'
                    }`}
                  >
                    {state.notif ? (
                      <BellRing className="h-[17px] w-[17px]" strokeWidth={2.2} />
                    ) : (
                      <Bell className="h-[17px] w-[17px]" strokeWidth={2} />
                    )}
                    <span>{state.notif ? 'Alerts are on' : 'Turn on match alerts'}</span>
                  </button>
                  <p className="mt-[8px] m-0 text-center text-[12.5px] leading-[1.45] text-[var(--mu)]">
                    In-app alerts are always active, even if browser alerts are muted.
                  </p>
                </div>
              </div>

              <div className="mt-auto flex gap-[10px] pt-[26px]">
                <button
                  type="button"
                  onClick={() => onGoStep(1)}
                  className="vigil-press flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-full border border-[var(--bd)] bg-[var(--s)] px-[16px] text-[14.5px] font-semibold text-[var(--tx)] hover:bg-[var(--s2)]"
                >
                  <ArrowLeft className="h-[16px] w-[16px]" strokeWidth={2.2} />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={onStartSearching}
                  className="vigil-press flex min-h-[48px] flex-[2] cursor-pointer items-center justify-center gap-[8px] rounded-full border-0 bg-[var(--pr)] px-[22px] text-[15px] font-semibold text-[var(--pt)] shadow-xs hover:opacity-92"
                >
                  <span>Start searching</span>
                  <Compass className="h-[17px] w-[17px]" strokeWidth={2.2} />
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
