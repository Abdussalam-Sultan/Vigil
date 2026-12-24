import { Loader2 } from 'lucide-react';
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
          className={`h-[4px] flex-1 rounded-full transition-colors duration-300 ${
            idx <= step ? 'bg-[var(--pr)]' : 'bg-[var(--bd)]'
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
      <div className="mx-auto max-w-[480px] px-[4px] py-[64px] text-center anim-fade-up">
        <Loader2 className="mx-auto mb-[18px] h-[34px] w-[34px] animate-spin text-[var(--pr)]" />
        <h1 className="font-display mb-[6px] text-[28px] font-bold">
          Searching for you…
        </h1>
        <p className="m-0 text-[15px] text-[var(--mu)] transition-opacity duration-300">
          {scanMessage}
        </p>
      </div>
    );
  }

  if (state.ob === 0) {
    return (
      <div key="ob-0" className="mx-auto max-w-[480px] anim-fade-up">
        <div className="font-display mt-[10px] mb-[24px] text-[22px] font-bold tracking-[-0.03em] text-[var(--tx)]">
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

        <div className="mt-[22px] flex gap-[10px]">
          <button
            type="button"
            onClick={() => onGoStep(1)}
            className="vigil-press min-h-[46px] flex-[2] cursor-pointer rounded-[10px] border-0 bg-[var(--pr)] px-[16px] text-center text-[15px] font-semibold text-[var(--pt)] hover:opacity-90"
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

        <div className="mt-[22px] flex gap-[10px]">
          <button
            type="button"
            onClick={() => onGoStep(0)}
            className="vigil-press min-h-[46px] flex-1 cursor-pointer rounded-[10px] border border-[var(--bd)] bg-transparent px-[16px] text-center text-[15px] font-semibold text-[var(--tx)] hover:bg-[var(--s2)]"
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => onGoStep(2)}
            className="vigil-press min-h-[46px] flex-[2] cursor-pointer rounded-[10px] border-0 bg-[var(--pr)] px-[16px] text-center text-[15px] font-semibold text-[var(--pt)] hover:opacity-90"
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
        className="vigil-input"
      />

      <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
        Alerts
      </label>
      <button
        type="button"
        onClick={onToggleNotif}
        className={`vigil-press min-h-[46px] w-full cursor-pointer rounded-[10px] border px-[16px] text-center text-[14.5px] font-semibold ${
          state.notif
            ? 'border-[var(--pr)] bg-[var(--pl)] text-[var(--pr)]'
            : 'border-[var(--bd)] bg-[var(--s)] text-[var(--tx)] hover:border-[var(--bd-strong)]'
        }`}
      >
        {state.notif ? 'Alerts on' : 'Turn on alerts'}
      </button>
      <p className="mt-[8px] text-[13px] leading-[1.48] text-[var(--mu)]">
        You’ll also get alerts inside the app, even if browser alerts are blocked.
      </p>

      <div className="mt-[22px] flex gap-[10px]">
        <button
          type="button"
          onClick={() => onGoStep(1)}
          className="vigil-press min-h-[46px] flex-1 cursor-pointer rounded-[10px] border border-[var(--bd)] bg-transparent px-[16px] text-center text-[15px] font-semibold text-[var(--tx)] hover:bg-[var(--s2)]"
        >
          Back
        </button>
        <button
          type="button"
          onClick={onStartSearching}
          className="vigil-press min-h-[46px] flex-[2] cursor-pointer rounded-[10px] border-0 bg-[var(--pr)] px-[16px] text-center text-[15px] font-semibold text-[var(--pt)] hover:opacity-90"
        >
          Start searching
        </button>
      </div>
    </div>
  );
}
