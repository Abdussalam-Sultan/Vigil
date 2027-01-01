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
          : `vigil-press cursor-pointer whitespace-nowrap shrink-0 rounded-[6px] border-0 bg-transparent px-[6px] py-[2px] text-[12px] font-medium transition-colors ${
              copied
                ? 'text-[var(--pr)] font-semibold'
                : 'text-[var(--mu)] hover:text-[var(--pr)]'
            }`
      }
    >
      {copied ? copiedLabel : label}
    </button>
  );
}
