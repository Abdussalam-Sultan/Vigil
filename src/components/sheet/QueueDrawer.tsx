import { useEffect, useState } from 'react';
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
        className={`vigil-scroll pb-safe-sheet max-h-[88vh] w-full max-w-[560px] overflow-y-auto rounded-t-[28px] bg-[var(--s)] px-[18px] pt-[14px] lg:h-full lg:max-h-full lg:w-[400px] lg:max-w-[90vw] lg:rounded-none lg:rounded-l-[28px] lg:pt-[22px] ${
          closing ? 'anim-sheet-down' : 'anim-sheet-up'
        }`}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-[14px] h-[4px] w-[40px] rounded-[9px] bg-[var(--bd)] lg:hidden"
        />

        <div className="mb-[14px] flex items-center justify-between gap-[10px]">
          <div>
            <h2 className="font-display text-[22px] font-bold text-[var(--tx)]">
              Waiting queue
            </h2>
            <p className="m-0 text-[13.5px] text-[var(--mu)] tabular-nums">
              {items.length} match{items.length === 1 ? '' : 'es'} ready to review
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              handleClose();
              onOpenAddUrl();
            }}
            className="cursor-pointer whitespace-nowrap shrink-0 rounded-[12px] border-0 bg-[var(--pl)] px-[12px] py-[8px] text-[13px] font-semibold text-[var(--pr)] transition-all duration-150 hover:opacity-90 active:scale-95"
          >
            + Add link
          </button>
        </div>

        {items.length === 0 ? (
          <div className="rounded-[18px] bg-[var(--bg)] px-[16px] py-[28px] text-center text-[14px] text-[var(--mu)]">
            No matches waiting right now.
          </div>
        ) : (
          <div className="flex flex-col gap-[8px]">
            {items.map((item) => {
              const days = daysUntil(item.deadline);
              const isCurrent = item.id === activeId;
              return (
                <div
                  key={item.id}
                  className={`rounded-[18px] border-[1.5px] p-[14px] transition-colors duration-150 ${
                    isCurrent
                      ? 'border-[var(--pr)] bg-[var(--pl)]/35'
                      : 'border-[var(--bd)] bg-[var(--bg)]'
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
                        className="flex-1 cursor-pointer rounded-[12px] border-0 bg-[var(--pr)] px-[12px] py-[8px] text-[13px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.97]"
                      >
                        Review next
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSkip(item)}
                      className="cursor-pointer rounded-[12px] border-0 bg-[var(--s2)] px-[12px] py-[8px] text-[13px] font-semibold text-[var(--tx)] transition-all duration-150 hover:opacity-90 active:scale-[0.97]"
                    >
                      Skip
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={handleClose}
          className="mt-[16px] w-full cursor-pointer rounded-[16px] border-[1.5px] border-[var(--bd)] bg-transparent p-[12px] text-center text-[14.5px] font-semibold text-[var(--tx)] transition-all duration-150 hover:bg-[var(--s2)] active:scale-[0.97]"
        >
          Close
        </button>
      </div>
    </div>
  );
}
