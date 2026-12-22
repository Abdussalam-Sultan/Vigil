import { useEffect, useRef, useState } from 'react';
import { copyToClipboard } from '../../utils/vigil';

interface CopyButtonProps {
  value: string;
  onError?: () => void;
  label?: string;
  copiedLabel?: string;
  className?: string;
}

export function CopyButton({
  value,
  onError,
  label = 'Copy',
  copiedLabel = 'Copied ✓',
  className,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copyToClipboard(value);
    if (!ok) {
      onError?.();
      return;
    }
    setCopied(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={
        className
          ? className
          : `cursor-pointer whitespace-nowrap shrink-0 rounded-[10px] border-0 px-[12px] py-[5px] text-[12.5px] font-semibold transition-all duration-150 active:scale-95 ${
              copied
                ? 'bg-[var(--pr)] text-[var(--pt)]'
                : 'bg-[var(--pl)] text-[var(--pr)] hover:opacity-90'
            }`
      }
    >
      {copied ? copiedLabel : label}
    </button>
  );
}
