import { DESTINATIONS, KINDS, LEVELS } from '../../constants/vigil';
import type { OnboardingStep, VigilState } from '../../types/vigil';
import { ChipGroup } from '../ui/ChipGroup';
import { ClearableInput } from '../ui/ClearableInput';
import { Stepper } from '../ui/Stepper';

interface OnboardingViewProps {
  state: VigilState;
  scanMessage: string;
  onUpdateProfile: (key: string, value: string) => void;
  onUpdateQuery: (value: string) => void;
  onToggleMulti: (field: 'kinds' | 'dest', value: string) => void;
  onSetLevel: (level: string) => void;
  onSetCap: (cap: number) => void;
  onSetTime: (time: string) => void;
  onToggleNotif: () => void;
  onGoStep: (step: OnboardingStep) => void;
  onStartSearching: () => void;
}

function StepDots({ step }: { step: number }) {
  return (
    <div className="mb-[22px] flex gap-[6px]" aria-label={`Step ${step + 1} of 3`}>
      {[0, 1, 2].map((idx) => (
        <i
          key={idx}
          className={`h-[5px] flex-1 rounded-[9px] transition-colors duration-300 ${
            idx <= step ? 'bg-[var(--pr)]' : 'bg-[var(--s2)]'
          }`}
        />
      ))}
    </div>
  );
}

export function OnboardingView({
  state,
  scanMessage,
  onUpdateProfile,
  onUpdateQuery,
  onToggleMulti,
  onSetLevel,
  onSetCap,
  onSetTime,
  onToggleNotif,
  onGoStep,
  onStartSearching,
}: OnboardingViewProps) {
  if (state.ob === -1) {
    return (
      <div className="mx-auto max-w-[480px] px-[4px] py-[60px] text-center anim-fade-up">
        <div className="anim-pulse-dot mx-auto mb-[22px] h-[46px] w-[46px] rounded-full bg-[var(--pr)] shadow-[0_0_0_4px_var(--pl)]" />
        <h1 className="font-display mb-[6px] text-[30px] font-bold">
          Searching for you…
        </h1>
        <p className="m-0 text-[var(--mu)] transition-opacity duration-300">
          {scanMessage}
        </p>
      </div>
    );
  }

  if (state.ob === 0) {
    return (
      <div key="ob-0" className="mx-auto max-w-[480px] anim-fade-up">
        <div className="font-display mt-[10px] mb-[24px] flex items-center gap-[10px] text-[21px] font-bold tracking-[-0.02em]">
          <span className="inline-block h-[12px] w-[12px] rounded-full bg-[var(--pr)] shadow-[0_0_0_4px_var(--pl)]" />
          Vigil
        </div>
        <StepDots step={0} />
        <h1 className="font-display mb-[4px] text-[30px] font-bold">
          Let’s set you up
        </h1>
        <p className="mb-[18px] text-[var(--mu)]">
          Two minutes, once. Vigil reuses these details in every application.
        </p>

        <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
          Full name
        </label>
        <ClearableInput
          value={state.p.name || ''}
          onChange={(v) => onUpdateProfile('name', v)}
          placeholder="As on your documents"
        />

        <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
          Email
        </label>
        <ClearableInput
          type="email"
          value={state.p.email || ''}
          onChange={(v) => onUpdateProfile('email', v)}
        />

        <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
          Country of residence
        </label>
        <ClearableInput
          value={state.p.country || ''}
          onChange={(v) => onUpdateProfile('country', v)}
        />

        <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
          University or school
        </label>
        <ClearableInput
          value={state.p.school || ''}
          onChange={(v) => onUpdateProfile('school', v)}
        />

        <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
          Course and year
        </label>
        <ClearableInput
          value={state.p.course || ''}
          onChange={(v) => onUpdateProfile('course', v)}
          placeholder="e.g. Computer Engineering, 300 level"
        />

        <div className="mt-[18px] flex gap-[10px]">
          <button
            type="button"
            onClick={() => onGoStep(1)}
            className="flex-[2] cursor-pointer rounded-[16px] border-0 bg-[var(--pr)] p-[15px] text-center text-[16px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.97]"
          >
            Continue
          </button>
        </div>
      </div>
    );
  }

  if (state.ob === 1) {
    return (
      <div key="ob-1" className="mx-auto max-w-[480px] anim-fade-up">
        <StepDots step={1} />
        <h1 className="font-display mb-[4px] text-[30px] font-bold">
          What should I look for?
        </h1>
        <p className="mb-[18px] text-[var(--mu)]">
          Pick any that apply. You can change this anytime.
        </p>

        <label className="mt-[14px] mb-[7px] block text-[13px] font-medium text-[var(--mu)]">
          Opportunity types
        </label>
        <ChipGroup
          options={KINDS}
          selected={state.kinds}
          multi
          onToggle={(v) => onToggleMulti('kinds', v)}
        />

        <label className="mt-[16px] mb-[7px] block text-[13px] font-medium text-[var(--mu)]">
          Study level
        </label>
        <ChipGroup options={LEVELS} selected={state.level} onToggle={onSetLevel} />

        <label className="mt-[16px] mb-[7px] block text-[13px] font-medium text-[var(--mu)]">
          Where
        </label>
        <ChipGroup
          options={DESTINATIONS}
          selected={state.dest}
          multi
          onToggle={(v) => onToggleMulti('dest', v)}
        />

        <label className="mt-[16px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
          Anything specific? (optional)
        </label>
        <ClearableInput
          multiline
          value={state.q}
          onChange={onUpdateQuery}
          placeholder="e.g. fully funded, engineering or AI, no application fee"
        />

        <div className="mt-[18px] flex gap-[10px]">
          <button
            type="button"
            onClick={() => onGoStep(0)}
            className="flex-1 cursor-pointer rounded-[16px] border-[1.5px] border-[var(--bd)] bg-transparent p-[15px] text-center text-[16px] font-semibold text-[var(--tx)] transition-all duration-150 hover:bg-[var(--s2)] active:scale-[0.97]"
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => onGoStep(2)}
            className="flex-[2] cursor-pointer rounded-[16px] border-0 bg-[var(--pr)] p-[15px] text-center text-[16px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.97]"
          >
            Continue
          </button>
        </div>
      </div>
    );
  }

  return (
    <div key="ob-2" className="mx-auto max-w-[480px] anim-fade-up">
      <StepDots step={2} />
      <h1 className="font-display mb-[4px] text-[30px] font-bold">
        Your daily routine
      </h1>
      <p className="mb-[18px] text-[var(--mu)]">
        Vigil searches each morning and asks before it prepares anything.
      </p>

      <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
        Applications to prepare per day
      </label>
      <Stepper value={state.cap} onChange={onSetCap} />

      <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
        Morning search time
      </label>
      <input
        type="time"
        value={state.time}
        onChange={(e) => onSetTime(e.target.value || '08:00')}
        className="w-full rounded-[14px] border-[1.5px] border-transparent bg-[var(--bg)] px-[14px] py-[13px] text-[16px] text-[var(--tx)] transition-colors focus:border-[var(--pr)] focus:bg-[var(--s)] focus:outline-none"
      />

      <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
        Alerts
      </label>
      <button
        type="button"
        onClick={onToggleNotif}
        className={`w-full cursor-pointer rounded-[16px] border-0 p-[15px] text-center text-[16px] font-semibold transition-all duration-150 active:scale-[0.97] ${
          state.notif
            ? 'bg-[var(--pr)] text-[var(--pt)]'
            : 'bg-[var(--s2)] text-[var(--tx)] hover:opacity-90'
        }`}
      >
        {state.notif ? 'Alerts on' : 'Turn on alerts'}
      </button>
      <p className="mt-[8px] text-[14px] text-[var(--mu)]">
        You’ll also get alerts inside the app, even if browser alerts are blocked.
      </p>

      <div className="mt-[18px] flex gap-[10px]">
        <button
          type="button"
          onClick={() => onGoStep(1)}
          className="flex-1 cursor-pointer rounded-[16px] border-[1.5px] border-[var(--bd)] bg-transparent p-[15px] text-center text-[16px] font-semibold text-[var(--tx)] transition-all duration-150 hover:bg-[var(--s2)] active:scale-[0.97]"
        >
          Back
        </button>
        <button
          type="button"
          onClick={onStartSearching}
          className="flex-[2] cursor-pointer rounded-[16px] border-0 bg-[var(--pr)] p-[15px] text-center text-[16px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.97]"
        >
          Start searching
        </button>
      </div>
    </div>
  );
}
