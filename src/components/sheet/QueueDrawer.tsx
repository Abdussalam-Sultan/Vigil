import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Opportunity } from '../../types/vigil';
import { daysUntil } from '../../utils/vigil';

interface QueueDrawerProps {
  open: boolean;
  items: Opportunity[];
  activeId?: string;
  onClose: () => void;
  onSelectFront: (id: string) => void;
  onSkip: (item: Opportunity) => void;
  onOpenAddUrl: () => void;
}

export function QueueDrawer({
  open,
  items,
  activeId,
  onClose,
  onSelectFront,
  onSkip,
  onOpenAddUrl,
}: QueueDrawerProps) {
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (!open) return;
    setClosing(false);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!open) return null;

  const handleClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      setClosing(false);
      onClose();
    }, 170);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Waiting queue"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className={`fixed inset-0 z-30 flex items-end justify-center bg-[var(--scrim)] backdrop-blur-[2px] lg:items-stretch lg:justify-end ${
        closing ? 'anim-backdrop-out' : 'anim-backdrop-in'
      }`}
    >
      <div
        className={`flex max-h-[88vh] w-full max-w-[560px] flex-col rounded-t-[26px] bg-[var(--s)] lg:h-full lg:max-h-full lg:w-[400px] lg:max-w-[90vw] lg:rounded-none lg:rounded-l-[26px] ${
          closing ? 'anim-sheet-down' : 'anim-sheet-up'
        }`}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-[10px] mb-[2px] h-[4px] w-[36px] shrink-0 rounded-full bg-[var(--bd)] lg:hidden"
        />

        <div className="flex shrink-0 items-center justify-between gap-[10px] px-[20px] pt-[12px] pb-[12px] lg:pt-[20px]">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[var(--tx)]">
              Up next
            </h2>
            <p className="m-0 text-[13px] text-[var(--mu)] tabular-nums">
              {items.length} waiting to review
            </p>
          </div>
          <div className="flex items-center gap-[8px]">
            <button
              type="button"
              onClick={() => {
                handleClose();
                onOpenAddUrl();
              }}
              className="min-h-[38px] cursor-pointer whitespace-nowrap shrink-0 rounded-[11px] border-0 bg-[var(--pl)] px-[12px] py-[6px] text-[13px] font-semibold text-[var(--pr)]"
            >
              + Add
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close"
              className="flex h-[38px] w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-[var(--bg)] text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>

        <div className="vigil-scroll pb-safe-sheet min-h-0 flex-1 overflow-y-auto px-[20px]">

        {items.length === 0 ? (
          <div className="rounded-[18px] bg-[var(--bg)] px-[16px] py-[28px] text-center text-[14px] text-[var(--mu)]">
            No matches waiting right now.
          </div>
        ) : (
          <div className="flex flex-col gap-[8px]">
            {items.map((item, idx) => {
              const days = daysUntil(item.deadline);
              const isCurrent = item.id === activeId;
              return (
                <div
                  key={item.id}
                  style={{ '--stagger': idx } as React.CSSProperties}
                  className={`anim-stagger-item rounded-[18px] border p-[14px] transition-colors duration-150 ${
                    isCurrent
                      ? 'border-[var(--pr)] bg-[var(--pl)]/35'
                      : 'border-[var(--bd)]/80 bg-[var(--bg)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-[10px]">
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-[16px] font-bold text-[var(--tx)]">
                        {item.title}
                      </h3>
                      <p className="m-0 mt-[2px] text-[13px] text-[var(--mu)]">
                        {item.provider}
                        {days !== null && days >= 0 ? ` · ${days}d left` : ''}
                        {item.amount ? ` · ${item.amount}` : ''}
                      </p>
                    </div>
                    <span className="font-display tabular-nums shrink-0 text-[16px] font-bold text-[var(--pr)]">
                      {Number(item.match) || 0}%
                    </span>
                  </div>

                  <div className="mt-[10px] flex items-center gap-[8px]">
                    {isCurrent ? (
                      <span className="flex-1 text-[12.5px] font-semibold text-[var(--pr)]">
                        Currently on Today
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectFront(item.id);
                          handleClose();
                        }}
                        className="vigil-press min-h-[42px] flex-1 cursor-pointer rounded-[12px] border-0 bg-[var(--pr)] px-[12px] py-[8px] text-[13px] font-semibold text-[var(--pt)] hover:opacity-92"
                      >
                        Review next
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSkip(item)}
                      className="vigil-press min-h-[42px] cursor-pointer rounded-[12px] border-0 bg-[var(--s2)] px-[14px] py-[8px] text-[13px] font-semibold text-[var(--tx)] hover:opacity-90"
                    >
                      Skip
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        </div>
      </div>
    </div>
  );
}
