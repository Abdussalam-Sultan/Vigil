import { Bell, ChevronRight } from 'lucide-react';
import type { InboxNotification } from '../../types/vigil';

interface InboxViewProps {
  inbox: InboxNotification[];
  onOpenItem: (id?: string) => void;
  onClearInbox: () => void;
}

export function InboxView({ inbox, onOpenItem, onClearInbox }: InboxViewProps) {
  return (
    <div className="anim-fade-up">
      <div className="mb-[18px] flex items-end justify-between gap-[12px]">
        <div>
          <h1 className="font-display mb-[4px] text-[28px] font-bold">Inbox</h1>
          <p className="m-0 text-[14.5px] text-[var(--mu)]">
            Matches, deadline reminders, and run updates.
          </p>
        </div>
        {inbox.length > 0 && (
          <button
            type="button"
            onClick={onClearInbox}
            className="min-h-[40px] cursor-pointer whitespace-nowrap shrink-0 rounded-[12px] border-0 bg-transparent px-[10px] py-[8px] text-[13.5px] font-semibold text-[var(--mu)] transition-colors hover:bg-[var(--s2)] hover:text-[var(--tx)] active:scale-[0.96]"
          >
            Clear all
          </button>
        )}
      </div>

      {inbox.length === 0 ? (
        <div className="vigil-card rounded-[24px] border border-[var(--bd)]/70 px-[24px] py-[44px] text-center">
          <div className="mx-auto mb-[12px] flex h-[48px] w-[48px] items-center justify-center rounded-full bg-[var(--s2)] text-[var(--mu)]">
            <Bell className="h-[22px] w-[22px]" strokeWidth={1.8} />
          </div>
          <h2 className="font-display mb-[4px] text-[18px] font-bold text-[var(--tx)]">
            All quiet here
          </h2>
          <p className="m-0 mx-auto max-w-[260px] text-[14px] text-[var(--mu)]">
            New matches, upcoming deadlines, and scheduled run reports will land here.
          </p>
        </div>
      ) : (
        <div className="vigil-card mb-[14px] overflow-hidden rounded-[22px] border border-[var(--bd)]/70">
          {inbox.map((note, idx) => {
            const clickable = Boolean(note.id);
            const divider = idx < inbox.length - 1 ? 'border-b border-[var(--bd)]' : '';
            const content = (
              <>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-[10px]">
                    <h3 className="font-display text-[15.5px] font-bold text-[var(--tx)]">
                      {note.t}
                    </h3>
                    <span className="tabular-nums shrink-0 text-[11.5px] text-[var(--mu)]">
                      {note.at.split(',')[0]}
                    </span>
                  </div>
                  <p className="m-0 mt-[3px] text-[13.5px] leading-[1.45] text-[var(--mu)] [overflow-wrap:anywhere]">
                    {note.b}
                  </p>
                </div>
                {clickable && (
                  <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--mu)]/70" />
                )}
              </>
            );

            if (clickable) {
              return (
                <button
                  key={`${note.at}-${idx}`}
                  type="button"
                  onClick={() => onOpenItem(note.id)}
                  className={`flex min-h-[64px] w-full cursor-pointer items-center gap-[12px] border-0 bg-transparent px-[16px] py-[14px] text-left transition-colors duration-150 hover:bg-[var(--bg)]/60 active:bg-[var(--bg)] ${divider}`}
                >
                  {content}
                </button>
              );
            }

            return (
              <div
                key={`${note.at}-${idx}`}
                className={`flex min-h-[64px] items-center gap-[12px] px-[16px] py-[14px] ${divider}`}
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
