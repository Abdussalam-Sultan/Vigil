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
    <div className="mx-auto max-w-[780px]">
      <div className="mb-[18px] flex items-center justify-between gap-[12px]">
        <h1 className="font-display text-[28px] font-bold tracking-[-0.025em] text-[var(--tx)] sm:text-[30px]">
          Inbox
        </h1>
        {inbox.length > 0 && (
          <button
            type="button"
            onClick={onClearInbox}
            className="vigil-press min-h-[38px] cursor-pointer whitespace-nowrap shrink-0 rounded-[9px] border-0 bg-transparent px-[10px] py-[6px] text-[13.5px] font-medium text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]"
          >
            Clear all
          </button>
        )}
      </div>

      {inbox.length === 0 ? (
        <div className="vigil-card rounded-[14px] px-[24px] py-[44px] text-center">
          <div className="mx-auto mb-[12px] flex h-[44px] w-[44px] items-center justify-center rounded-full bg-[var(--s2)] text-[var(--mu)]">
            <Bell className="h-[20px] w-[20px]" strokeWidth={1.8} />
          </div>
          <h2 className="font-display mb-[4px] text-[17px] font-semibold text-[var(--tx)]">
            No notifications
          </h2>
          <p className="m-0 mx-auto max-w-[260px] text-[13.5px] text-[var(--mu)]">
            Matches, deadline reminders, and run updates appear here.
          </p>
        </div>
      ) : (
        <div className="vigil-card mb-[14px] overflow-hidden rounded-[14px]">
          {inbox.map((note, idx) => {
            const clickable = Boolean(note.id);
            const divider = idx < inbox.length - 1 ? 'border-b border-[var(--bd)]' : '';
            const staggerStyle = { '--stagger': idx } as CSSProperties;
            const content = (
              <>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-[10px]">
                    <h3 className="font-display text-[15px] font-semibold text-[var(--tx)] transition-colors group-hover:text-[var(--pr)]">
                      {note.t}
                    </h3>
                    <span className="tabular-nums shrink-0 text-[12px] text-[var(--mu)]">
                      {note.at.split(',')[0]}
                    </span>
                  </div>
                  <p className="m-0 mt-[2px] text-[13.5px] leading-[1.45] text-[var(--mu)] [overflow-wrap:anywhere]">
                    {note.b}
                  </p>
                </div>
                {clickable && (
                  <ChevronRight className="h-[16px] w-[16px] shrink-0 text-[var(--mu)]/55 transition-transform duration-150 group-hover:translate-x-[2px] group-hover:text-[var(--pr)]" />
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
                  className={`group anim-stagger-item flex min-h-[62px] w-full cursor-pointer items-center gap-[12px] border-0 bg-transparent px-[18px] py-[13px] text-left transition-colors duration-150 hover:bg-[var(--s2)]/65 ${divider}`}
                >
                  {content}
                </button>
              );
            }

            return (
              <div
                key={`${note.at}-${idx}`}
                style={staggerStyle}
                className={`anim-stagger-item flex min-h-[62px] items-center gap-[12px] px-[18px] py-[13px] ${divider}`}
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
