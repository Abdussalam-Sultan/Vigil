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
      <div className="mb-[18px] flex items-center justify-between gap-[12px]">
        <h1 className="font-display text-[27px] font-bold tracking-[-0.028em] text-[var(--tx)] sm:text-[31px]">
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
        <div className="vigil-card rounded-[14px] px-[24px] py-[46px] text-center">
          <div className="mx-auto mb-[12px] flex h-[40px] w-[40px] items-center justify-center rounded-[10px] bg-[var(--s2)] text-[var(--mu)]">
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
        <div className="vigil-card divide-y divide-[var(--bd)] overflow-hidden rounded-[14px]">
          {inbox.map((note, idx) => {
            const clickable = Boolean(note.id);
            const staggerStyle = { '--stagger': idx } as CSSProperties;
            const datePart = note.at.split(',')[0];
            const isUnread = !note.r;

            const content = (
              <>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-[12px]">
                    <div className="flex min-w-0 items-center gap-[7px]">
                      {isUnread && (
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
                      <h3
                        className={`font-display line-clamp-1 text-[14.5px] leading-[1.35] transition-colors group-hover:text-[var(--pr)] ${
                          isUnread ? 'font-semibold text-[var(--tx)]' : 'font-medium text-[var(--tx)]/85'
                        }`}
                      >
                        {note.t}
                      </h3>
                    </div>
                    <span className="tabular-nums shrink-0 text-[12px] text-[var(--mu)]">
                      {datePart}
                    </span>
                  </div>
                  <p className="m-0 mt-[3px] line-clamp-2 max-w-[64ch] text-[13px] leading-[1.48] text-[var(--mu)] [overflow-wrap:anywhere]">
                    {note.b}
                  </p>
                </div>
                {clickable && (
                  <ChevronRight className="mt-[2px] h-[15px] w-[15px] shrink-0 self-start text-[var(--mu)] transition-transform duration-150 group-hover:translate-x-[2px] group-hover:text-[var(--pr)]" />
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
                  className={`group anim-stagger-item flex min-h-[60px] w-full cursor-pointer items-start gap-[10px] border-0 px-[16px] py-[13px] text-left transition-colors duration-150 hover:bg-[var(--s2)]/55 sm:px-[18px] ${
                    isUnread ? 'bg-[var(--pl)]/35' : 'bg-transparent'
                  }`}
                >
                  {content}
                </button>
              );
            }

            return (
              <div
                key={`${note.at}-${idx}`}
                style={staggerStyle}
                className={`anim-stagger-item flex min-h-[60px] items-start gap-[10px] px-[16px] py-[13px] sm:px-[18px] ${
                  isUnread ? 'bg-[var(--pl)]/35' : ''
                }`}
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
