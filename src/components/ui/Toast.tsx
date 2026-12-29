import { X } from 'lucide-react';
import type { ToastState } from '../../types/vigil';

interface ToastProps {
  toast: ToastState | null;
  onAction: () => void;
  onSecondaryAction?: () => void;
  onDismiss: () => void;
}

export function Toast({ toast, onAction, onSecondaryAction, onDismiss }: ToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`top-safe-toast fixed left-1/2 z-50 flex w-max max-w-[min(420px,94vw)] -translate-x-1/2 items-center gap-[8px] rounded-[18px] border border-[var(--bd)] bg-[var(--s)] py-[9px] pr-[8px] pl-[14px] text-[13px] font-medium leading-[1.35] text-[var(--tx)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        toast
          ? 'translate-y-0 scale-100 opacity-100 pointer-events-auto'
          : '-translate-y-[72px] scale-[0.96] opacity-0 pointer-events-none'
      }`}
      style={{ boxShadow: 'var(--sh-menu)' }}
    >
      <span className="line-clamp-2 min-w-0 flex-1">{toast?.message}</span>
      {toast?.secondaryActionLabel && (
        <button
          type="button"
          onClick={() => onSecondaryAction?.()}
          className="cursor-pointer whitespace-nowrap shrink-0 rounded-full border border-[var(--bd)] bg-transparent px-[10px] py-[4px] text-[12px] font-medium text-[var(--tx)] transition-colors hover:bg-[var(--s2)] active:scale-95"
        >
          {toast.secondaryActionLabel}
        </button>
      )}
      {toast?.actionLabel && (
        <button
          type="button"
          onClick={onAction}
          className="cursor-pointer whitespace-nowrap shrink-0 rounded-full border-0 bg-[var(--pl)] px-[11px] py-[5px] text-[12px] font-semibold text-[var(--pr)] transition-opacity hover:opacity-85 active:scale-95"
        >
          {toast.actionLabel}
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="flex h-[26px] w-[26px] shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[var(--mu)] transition-colors hover:bg-[var(--s2)] hover:text-[var(--tx)]"
      >
        <X className="h-[13px] w-[13px]" />
      </button>
    </div>
  );
}
