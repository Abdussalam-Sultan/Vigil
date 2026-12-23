import type { CSSProperties } from 'react';
import { Bell, ChevronRight } from 'lucide-react';
import type { InboxNotification } from '../../types/vigil';

interface InboxViewProps {
  inbox: InboxNotification[];
  onOpenItem: (id?: string) => void;
  onClearInbox: () => void;
}

export function InboxView({ inbox, onOpenItem, onClearInbox }: InboxViewProps) {
  return (
    <div className="mx-auto max-w-[700px]">
      <div className="mb-[16px] flex items-center justify-between gap-[12px]">
        <h1 className="font-display text-[26px] font-bold tracking-[-0.025em] text-[var(--tx)] sm:text-[28px]">
          Notifications
        </h1>
        {inbox.length > 0 && (
          <button
            type="button"
            onClick={onClearInbox}
            className="vigil-press min-h-[36px] cursor-pointer whitespace-nowrap shrink-0 rounded-[9px] border-0 bg-transparent px-[10px] py-[6px] text-[13px] font-medium text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]"
          >
            Clear all
          </button>
        )}
      </div>

      {inbox.length === 0 ? (
        <div className="vigil-card rounded-[14px] px-[24px] py-[44px] text-center">
          <div className="mx-auto mb-[10px] flex h-[40px] w-[40px] items-center justify-center rounded-full bg-[var(--s2)] text-[var(--mu)]">
            <Bell className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </div>
          <h2 className="font-display mb-[4px] text-[16px] font-semibold text-[var(--tx)]">
            All caught up
          </h2>
          <p className="m-0 text-[13.5px] text-[var(--mu)]">
            No notifications right now.
          </p>
        </div>
      ) : (
        <div className="vigil-card overflow-hidden rounded-[14px]">
          {inbox.map((note, idx) => {
            const clickable = Boolean(note.id);
            const divider = idx < inbox.length - 1 ? 'border-b border-[var(--bd)]' : '';
            const staggerStyle = { '--stagger': idx } as CSSProperties;
            const datePart = note.at.split(',')[0];

            const content = (
              <>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-[10px]">
                    <div className="flex min-w-0 items-center gap-[7px]">
                      {!note.r && (
                        <span
                          aria-hidden="true"
                          className={`h-[6px] w-[6px] shrink-0 rounded-full ${
                            note.level === 'action'
                              ? 'bg-[var(--warn-tx)]'
                              : note.level === 'error'
                                ? 'bg-[var(--rd)]'
                                : 'bg-[var(--pr)]'
                          }`}
                        />
                      )}
                      <h3 className="font-display truncate text-[14.5px] font-semibold text-[var(--tx)] transition-colors group-hover:text-[var(--pr)]">
                        {note.t}
                      </h3>
                    </div>
                    <span className="tabular-nums shrink-0 text-[11.5px] text-[var(--mu)]">
                      {datePart}
                    </span>
                  </div>
                  <p className="m-0 mt-[2px] line-clamp-2 text-[13px] leading-[1.4] text-[var(--mu)]">
                    {note.b}
                  </p>
                </div>
                {clickable && (
                  <ChevronRight className="h-[15px] w-[15px] shrink-0 text-[var(--mu)]/55 transition-transform duration-150 group-hover:translate-x-[2px] group-hover:text-[var(--pr)]" />
                )}
              </>
            );

            if (clickable) {
              return (
                <button
                  key={`${note.at}-${idx}`}
                  type="button"
                  style={staggerStyle}
                  onClick={() => onOpenItem(note.id)}
                  className={`group anim-stagger-item flex min-h-[58px] w-full cursor-pointer items-center gap-[10px] border-0 bg-transparent px-[16px] py-[11px] text-left transition-colors duration-150 hover:bg-[var(--s2)]/65 ${divider}`}
                >
                  {content}
                </button>
              );
            }

            return (
              <div
                key={`${note.at}-${idx}`}
                style={staggerStyle}
                className={`anim-stagger-item flex min-h-[58px] items-center gap-[10px] px-[16px] py-[11px] ${divider}`}
              >
                {content}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
