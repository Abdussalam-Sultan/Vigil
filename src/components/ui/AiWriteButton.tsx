import { Loader2, Sparkles } from 'lucide-react';

interface AiWriteButtonProps {
  hasValue: boolean;
  busy?: boolean;
  label?: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Quiet, borderless inline AI action matching CopyButton so forms stay calm
 * and uncluttered while keeping Write / Rewrite one tap away.
 */
export function AiWriteButton({
  hasValue,
  busy = false,
  label,
  onClick,
  disabled = false,
  className,
}: AiWriteButtonProps) {
  const text = label || (hasValue ? 'Rewrite' : 'Write');
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      className={
        className
          ? className
          : 'vigil-press inline-flex shrink-0 cursor-pointer items-center gap-[3.5px] whitespace-nowrap rounded-[6px] border-0 bg-transparent px-[5px] py-[2px] text-[12px] font-medium text-[var(--mu)] transition-colors hover:text-[var(--pr)] disabled:cursor-not-allowed disabled:opacity-55'
      }
    >
      {busy ? (
        <Loader2 className="h-[11.5px] w-[11.5px] animate-spin text-[var(--pr)]" />
      ) : (
        <Sparkles className="h-[11.5px] w-[11.5px]" />
      )}
      <span>{busy ? 'Writing…' : text}</span>
    </button>
  );
}
