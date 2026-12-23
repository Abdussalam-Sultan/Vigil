import type { ToastState } from '../../types/vigil';

interface ToastProps {
  toast: ToastState | null;
  onAction: () => void;
}

export function Toast({ toast, onAction }: ToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`top-safe-toast fixed left-1/2 z-50 flex max-w-[92vw] -translate-x-1/2 items-center gap-[12px] rounded-[14px] bg-[var(--tx)] py-[11px] pr-[14px] pl-[16px] text-[13.5px] font-medium text-[var(--bg)] shadow-[0_12px_34px_rgba(0,0,0,0.22)] transition-all duration-260 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        toast
          ? 'translate-y-0 scale-100 opacity-100 pointer-events-auto'
          : '-translate-y-[84px] scale-[0.96] opacity-0 pointer-events-none'
      }`}
    >
      <span>{toast?.message}</span>
      {toast?.actionLabel && (
        <button
          type="button"
          onClick={onAction}
          className="cursor-pointer whitespace-nowrap shrink-0 border-0 bg-transparent p-0 text-[14px] font-semibold text-[var(--pl)] hover:opacity-85 active:scale-95"
        >
          {toast.actionLabel}
        </button>
      )}
    </div>
  );
}
