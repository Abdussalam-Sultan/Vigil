interface ChipGroupProps {
  options: readonly string[];
  selected: string | string[];
  onToggle: (value: string) => void;
  multi?: boolean;
}

export function ChipGroup({ options, selected, onToggle, multi = false }: ChipGroupProps) {
  return (
    <div className="flex flex-wrap gap-[7px]">
      {options.map((option) => {
        const isActive = multi
          ? Array.isArray(selected) && selected.includes(option)
          : selected === option;

        return (
          <button
            key={option}
            type="button"
            aria-pressed={isActive}
            onClick={() => onToggle(option)}
            className={`cursor-pointer rounded-full border-[1.5px] px-[14px] py-[8px] text-[14px] whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.96] ${
              isActive
                ? 'border-[var(--pr)] bg-[var(--pr)] text-[var(--pt)] font-medium'
                : 'border-[var(--bd)] bg-[var(--s)] text-[var(--tx)] hover:border-[var(--pr)]/60'
            }`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
