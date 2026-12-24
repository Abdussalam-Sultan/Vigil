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
          : `vigil-press cursor-pointer whitespace-nowrap shrink-0 rounded-[8px] border px-[10px] py-[4px] text-[12px] font-semibold ${
              copied
                ? 'border-[var(--pr)] bg-[var(--pr)] text-[var(--pt)]'
                : 'border-[var(--bd)] bg-[var(--s)] text-[var(--pr)] hover:border-[var(--pr)]/55'
            }`
      }
    >
      {copied ? copiedLabel : label}
    </button>
  );
}
