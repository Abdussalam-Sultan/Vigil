import { useRef } from 'react';

interface ClearableInputProps {
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'email' | 'tel';
  placeholder?: string;
  multiline?: boolean;
  id?: string;
  name?: string;
  autoComplete?: string;
  ariaLabel?: string;
  minHeight?: number;
  className?: string;
}

export function ClearableInput({
  value,
  onChange,
  type = 'text',
  placeholder = ' ',
  multiline = false,
  id,
  name,
  autoComplete,
  ariaLabel,
  minHeight = 110,
  className = '',
}: ClearableInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleClear = () => {
    onChange('');
    if (multiline) {
      textareaRef.current?.focus();
    } else {
      inputRef.current?.focus();
    }
  };

  const baseFieldClasses =
    'w-full rounded-[14px] border-[1.5px] border-transparent bg-[var(--bg)] px-[14px] py-[13px] pr-[44px] text-[16px] text-[var(--tx)] placeholder:text-[var(--mu)]/70 transition-colors duration-150 focus:border-[var(--pr)] focus:bg-[var(--s)] focus:outline-none';

  return (
    <div className="relative">
      {multiline ? (
        <textarea
          ref={textareaRef}
          id={id}
          name={name}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={ariaLabel}
          style={{ minHeight }}
          className={`${baseFieldClasses} resize-y ${className}`}
        />
      ) : (
        <input
          ref={inputRef}
          id={id}
          name={name}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete ?? (type === 'email' ? 'email' : undefined)}
          aria-label={ariaLabel}
          className={`${baseFieldClasses} ${className}`}
        />
      )}

      {value.length > 0 && (
        <button
          type="button"
          tabIndex={-1}
          onClick={handleClear}
          aria-label="Clear"
          className={`absolute right-[9px] flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-full border-0 bg-[var(--s2)] text-[15px] leading-none text-[var(--mu)] transition-all duration-150 hover:opacity-85 active:scale-90 ${
            multiline ? 'top-[10px]' : 'top-1/2 -translate-y-1/2'
          }`}
        >
          ×
        </button>
      )}
    </div>
  );
}
