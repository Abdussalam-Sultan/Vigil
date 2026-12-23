import { useRef } from 'react';
import { X } from 'lucide-react';

interface ClearableInputProps {
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'email' | 'tel' | 'url' | 'number' | 'date';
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
  placeholder = '',
  multiline = false,
  id,
  name,
  autoComplete,
  ariaLabel,
  minHeight = 96,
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

  const showClear = value.length > 0 && type !== 'date';
  const baseFieldClasses = `vigil-input ${showClear ? 'pr-[38px]' : ''} ${className}`;
  const resolvedAutoComplete =
    autoComplete ??
    (type === 'email' ? 'email' : type === 'url' ? 'url' : type === 'tel' ? 'tel' : undefined);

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
          className={`${baseFieldClasses} resize-y`}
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
          autoComplete={resolvedAutoComplete}
          aria-label={ariaLabel}
          className={baseFieldClasses}
        />
      )}

      {showClear && (
        <button
          type="button"
          tabIndex={-1}
          onClick={handleClear}
          aria-label="Clear"
          className={`absolute right-[7px] flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-[7px] border-0 bg-transparent text-[var(--mu)] transition-colors duration-150 hover:bg-[var(--s2)] hover:text-[var(--tx)] active:scale-90 ${
            multiline ? 'top-[8px]' : 'top-1/2 -translate-y-1/2'
          }`}
        >
          <X className="h-[14px] w-[14px]" strokeWidth={2} />
        </button>
      )}
    </div>
  );
}
