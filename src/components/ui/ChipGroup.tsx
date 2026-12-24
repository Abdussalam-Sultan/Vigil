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
            className={`vigil-press min-h-[36px] cursor-pointer rounded-[9px] border px-[12px] py-[6px] text-[13.5px] whitespace-nowrap shrink-0 transition-colors ${
              isActive
                ? 'border-[var(--pr)] bg-[var(--pr)] text-[var(--pt)] font-semibold'
                : 'border-[var(--bd)] bg-[var(--s)] text-[var(--tx)] font-medium hover:border-[var(--bd-strong)] hover:bg-[var(--s2)]/60'
            }`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
