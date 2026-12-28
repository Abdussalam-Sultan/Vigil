import { Check } from 'lucide-react';

interface ChipGroupProps {
  options: readonly string[];
  selected: string | string[];
  onToggle: (value: string) => void;
  multi?: boolean;
  icons?: Record<string, React.ReactNode>;
}

export function ChipGroup({
  options,
  selected,
  onToggle,
  multi = false,
  icons,
}: ChipGroupProps) {
  return (
    <div className="flex flex-wrap gap-[8px]">
      {options.map((option) => {
        const isActive = multi
          ? Array.isArray(selected) && selected.includes(option)
          : selected === option;
        const icon = icons?.[option];

        return (
          <button
            key={option}
            type="button"
            aria-pressed={isActive}
            onClick={() => onToggle(option)}
            className={`vigil-press inline-flex min-h-[38px] cursor-pointer items-center gap-[6px] rounded-full border px-[14px] py-[6px] text-[13.5px] whitespace-nowrap shrink-0 transition-all duration-150 ${
              isActive
                ? 'border-[var(--pr)] bg-[var(--pr)] text-[var(--pt)] font-semibold shadow-xs'
                : 'border-[var(--bd)] bg-[var(--s)] text-[var(--tx)] font-medium hover:border-[var(--pr)]/45 hover:bg-[var(--pl)]/55'
            }`}
          >
            {icon && (
              <span
                aria-hidden="true"
                className={`flex shrink-0 items-center ${isActive ? 'opacity-95' : 'text-[var(--mu)]'}`}
              >
                {icon}
              </span>
            )}
            <span>{option}</span>
            {isActive && multi && !icon && (
              <Check aria-hidden="true" className="h-[13.5px] w-[13.5px] shrink-0" strokeWidth={2.6} />
            )}
          </button>
        );
      })}
    </div>
  );
}
