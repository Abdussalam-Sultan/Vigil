import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption<T extends string | number = string> {
  value: T;
  label: string;
}

interface CustomSelectProps<T extends string | number = string> {
  value: T;
  onChange: (value: T) => void;
  options: SelectOption<T>[];
  placeholder?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  className?: string;
}

export function CustomSelect<T extends string | number = string>({
  value,
  onChange,
  options,
  placeholder = 'Select…',
  ariaLabel,
  size = 'md',
  align = 'left',
  className = '',
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selectedIdx = options.findIndex((o) => o.value === value);
  const selected = selectedIdx >= 0 ? options[selectedIdx] : undefined;

  useEffect(() => {
    if (!open) return;
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, selectedIdx]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % Math.max(1, options.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? options.length - 1 : prev - 1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const chosen = options[activeIndex];
      if (chosen) {
        onChange(chosen.value);
      }
      setOpen(false);
    }
  };

  const heightCls = size === 'sm' ? 'min-h-[36px] py-[6px] text-[13px]' : 'min-h-[42px] py-[9px] text-[14px]';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className={`flex w-full cursor-pointer items-center justify-between gap-[8px] rounded-[14px] border bg-[var(--s)] px-[14px] text-left font-medium transition-all duration-150 ${heightCls} ${
          open
            ? 'border-[var(--pr)] shadow-[0_0_0_4px_var(--ring)]'
            : 'border-[var(--bd)] hover:border-[var(--bd-strong)]'
        } ${selected ? 'text-[var(--tx)]' : 'text-[var(--mu)]'}`}
      >
        <span className="truncate">{selected ? selected.label : placeholder}</span>
        <ChevronDown
          aria-hidden="true"
          className={`h-[15px] w-[15px] shrink-0 text-[var(--mu)] transition-transform duration-150 ${
            open ? 'rotate-180 text-[var(--pr)]' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          className={`anim-panel-in vigil-scroll absolute z-40 mt-[6px] max-h-[248px] min-w-full overflow-y-auto rounded-[18px] border border-[var(--bd)] bg-[var(--s)] p-[6px] ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          style={{ boxShadow: 'var(--sh-menu)' }}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === activeIndex;
            return (
              <li
                key={String(opt.value)}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex min-h-[38px] cursor-pointer items-center justify-between gap-[10px] rounded-[12px] px-[11px] py-[7px] text-[13.5px] transition-colors ${
                  isSelected
                    ? 'bg-[var(--pl)] font-semibold text-[var(--pr)]'
                    : isHighlighted
                      ? 'bg-[var(--s2)] text-[var(--tx)]'
                      : 'font-medium text-[var(--tx)]'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && (
                  <Check aria-hidden="true" className="h-[14px] w-[14px] shrink-0 text-[var(--pr)]" strokeWidth={2.5} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
