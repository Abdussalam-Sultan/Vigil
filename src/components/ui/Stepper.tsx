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
        className="flex h-[46px] w-[46px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-[var(--bd)] bg-[var(--s)] text-[22px] text-[var(--tx)] transition-all duration-150 hover:border-[var(--pr)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
      >
        −
      </button>
      <b className="font-display tabular-nums min-w-[40px] text-center text-[30px] font-bold">
        {value}
      </b>
      <button
        type="button"
        aria-label="Increase daily limit"
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className="flex h-[46px] w-[46px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-[var(--bd)] bg-[var(--s)] text-[22px] text-[var(--tx)] transition-all duration-150 hover:border-[var(--pr)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}
