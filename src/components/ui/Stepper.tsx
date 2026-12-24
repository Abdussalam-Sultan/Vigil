interface StepperProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
}

export function Stepper({ value, min = 1, max = 10, onChange }: StepperProps) {
  return (
    <div className="my-[6px] flex items-center justify-center gap-[14px]">
      <button
        type="button"
        aria-label="Decrease daily limit"
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        className="vigil-press flex h-[42px] w-[42px] cursor-pointer items-center justify-center rounded-[10px] border border-[var(--bd)] bg-[var(--s)] text-[20px] text-[var(--tx)] hover:border-[var(--bd-strong)] disabled:cursor-not-allowed disabled:opacity-40"
      >
        −
      </button>
      <b className="font-display tabular-nums min-w-[40px] text-center text-[26px] font-bold">
        {value}
      </b>
      <button
        type="button"
        aria-label="Increase daily limit"
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className="vigil-press flex h-[42px] w-[42px] cursor-pointer items-center justify-center rounded-[10px] border border-[var(--bd)] bg-[var(--s)] text-[20px] text-[var(--tx)] hover:border-[var(--bd-strong)] disabled:cursor-not-allowed disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}
