import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { ToastContext, type ToastInput, type ToastTone } from './use-toast';

interface ToastItem extends ToastInput {
  id: string;
  tone: ToastTone;
}

const TONE_STYLES: Record<ToastTone, string> = {
  info: 'border-line bg-surface text-ink',
  success: 'border-sage-light bg-forest-soft text-forest',
  warning: 'border-butter-border bg-butter text-butter-ink',
  error: 'border-red-200 bg-red-50 text-red-900',
};

function ToastIcon({ tone }: { tone: ToastTone }) {
  if (tone === 'success') {
    return <CheckCircle2 className="h-4 w-4 shrink-0" />;
  }
  if (tone === 'warning' || tone === 'error') {
    return <AlertTriangle className="h-4 w-4 shrink-0" />;
  }
  return <Info className="h-4 w-4 shrink-0" />;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (input: ToastInput) => {
      const id = `${String(Date.now())}-${Math.random().toString(36).slice(2, 7)}`;
      const item: ToastItem = {
        id,
        title: input.title,
        description: input.description,
        tone: input.tone ?? 'info',
        durationMs: input.durationMs ?? 4500,
      };

      setToasts((prev) => [...prev.slice(-3), item]);

      window.setTimeout(() => {
        dismissToast(id);
      }, item.durationMs);
    },
    [dismissToast],
  );

  const value = useMemo(() => ({ pushToast, dismissToast }), [pushToast, dismissToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            role="status"
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-subtle',
              TONE_STYLES[item.tone],
            )}
          >
            <div className="mt-0.5">
              <ToastIcon tone={item.tone} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{item.title}</p>
              {item.description ? (
                <p className="mt-0.5 text-xs opacity-90">{item.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => {
                dismissToast(item.id);
              }}
              aria-label="Dismiss notification"
              className="rounded p-0.5 opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
