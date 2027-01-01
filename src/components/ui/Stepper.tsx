import { Minus, Plus } from 'lucide-react';

interface StepperProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
}

export function Stepper({ value, min = 1, max = 10, onChange }: StepperProps) {
  return (
    <div className="inline-flex items-center gap-[10px] rounded-full border border-[var(--bd)] bg-[var(--s2)]/70 p-[5px]">
      <button
        type="button"
        aria-label="Decrease daily limit"
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        className="vigil-press flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full border border-[var(--bd)] bg-[var(--s)] text-[var(--tx)] shadow-xs hover:border-[var(--pr)]/50 hover:text-[var(--pr)] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus className="h-[16px] w-[16px]" strokeWidth={2.25} />
      </button>
      <b className="font-display tabular-nums min-w-[44px] text-center text-[24px] font-bold text-[var(--tx)]">
        {value}
      </b>
      <button
        type="button"
        aria-label="Increase daily limit"
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className="vigil-press flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full border border-[var(--bd)] bg-[var(--s)] text-[var(--tx)] shadow-xs hover:border-[var(--pr)]/50 hover:text-[var(--pr)] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="h-[16px] w-[16px]" strokeWidth={2.25} />
      </button>
    </div>
  );
}
