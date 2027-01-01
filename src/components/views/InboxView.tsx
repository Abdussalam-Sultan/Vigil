import { useMemo, useState, type CSSProperties } from 'react';
import { Bell, CheckCheck, ChevronRight } from 'lucide-react';
import type { InboxNotification } from '../../types/vigil';

type InboxFilter = 'all' | 'unread' | 'action' | 'error' | 'updates';

interface InboxViewProps {
  inbox: InboxNotification[];
  onOpenItem: (id?: string, noteIndex?: number, note?: InboxNotification) => void;
  onMarkRead?: (noteIndex: number) => void;
  onMarkAllRead?: () => void;
  onClearInbox: () => void;
}

function isSearchNotification(note: InboxNotification): boolean {
  if (note.level === 'error') return false;
  return /new match|match(?:es)? found|search/i.test(note.t);
}

export function InboxView({
  inbox,
  onOpenItem,
  onMarkRead,
  onMarkAllRead,
  onClearInbox,
}: InboxViewProps) {
  const [filter, setFilter] = useState<InboxFilter>('all');

  const indexed = useMemo(
    () => inbox.map((note, origIndex) => ({ note, origIndex })),
    [inbox]
  );

  const counts = useMemo(() => {
    let unread = 0;
    let action = 0;
    let error = 0;
    let updates = 0;
    for (const n of inbox) {
      if (!n.r) unread += 1;
      if (n.level === 'action') action += 1;
      else if (n.level === 'error') error += 1;
      else updates += 1;
    }
    return { all: inbox.length, unread, action, error, updates };
  }, [inbox]);

  const filtered = useMemo(() => {
    return indexed.filter(({ note }) => {
      if (filter === 'unread') return !note.r;
      if (filter === 'action') return note.level === 'action';
      if (filter === 'error') return note.level === 'error';
      if (filter === 'updates') return note.level !== 'action' && note.level !== 'error';
      return true;
    });
  }, [indexed, filter]);

  const filterOptions: Array<{ key: InboxFilter; label: string; count: number }> = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'unread', label: 'Unread', count: counts.unread },
    { key: 'action', label: 'Action', count: counts.action },
    { key: 'error', label: 'Errors', count: counts.error },
    { key: 'updates', label: 'Updates', count: counts.updates },
  ];

  const emptyMessage =
    filter === 'unread'
      ? 'No unread notifications.'
      : filter === 'action'
        ? 'Nothing needs your action right now.'
        : filter === 'error'
          ? 'No error alerts.'
          : filter === 'updates'
            ? 'No general updates yet.'
            : 'No notifications right now.';

  return (
    <div className="mx-auto max-w-[700px]">
      <div className="mb-[14px] flex flex-wrap items-center justify-between gap-[10px]">
        <h1 className="font-display text-[26px] font-bold tracking-[-0.028em] text-[var(--tx)] sm:text-[30px]">
          Notifications
        </h1>
        {inbox.length > 0 && (
          <div className="flex items-center gap-[4px]">
            {counts.unread > 0 && onMarkAllRead && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="vigil-press inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-[5px] whitespace-nowrap rounded-full border-0 bg-[var(--pl)]/70 px-[11px] py-[5px] text-[12.5px] font-semibold text-[var(--pr)] hover:opacity-90"
              >
                <CheckCheck className="h-[14px] w-[14px]" />
                Mark read
              </button>
            )}
            <button
              type="button"
              onClick={onClearInbox}
              className="vigil-press min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-full border-0 bg-transparent px-[11px] py-[5px] text-[12.5px] font-medium text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {inbox.length > 0 && (
        <div
          role="tablist"
          aria-label="Filter notifications"
          className="no-scrollbar mb-[14px] flex gap-[6px] overflow-x-auto pb-[2px]"
        >
          {filterOptions.map((opt) => {
            const active = filter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(opt.key)}
                className={`vigil-press inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-[5px] whitespace-nowrap rounded-full border px-[12px] py-[4px] text-[12.5px] font-medium ${
                  active
                    ? 'border-[var(--pr)] bg-[var(--pr)] font-semibold text-[var(--pt)]'
                    : 'border-[var(--bd)] bg-[var(--s)] text-[var(--mu)] hover:text-[var(--tx)]'
                }`}
              >
                <span>{opt.label}</span>
                {opt.count > 0 && (
                  <span
                    className={`tabular-nums text-[11px] ${
                      active ? 'text-[var(--pt)]/85' : 'text-[var(--mu)]'
                    }`}
                  >
                    {opt.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="vigil-card anim-card-spring-in rounded-[22px] px-[24px] py-[42px] text-center">
          <div className="mx-auto mb-[12px] flex h-[44px] w-[44px] items-center justify-center rounded-full bg-[var(--pl)] text-[var(--pr)]">
            <Bell className="h-[19px] w-[19px]" strokeWidth={1.9} />
          </div>
          <h2 className="font-display mb-[4px] text-[16.5px] font-semibold text-[var(--tx)]">
            {filter === 'all' ? 'All caught up' : 'Nothing here'}
          </h2>
          <p className="m-0 text-[13.5px] text-[var(--mu)]">{emptyMessage}</p>
          {filter !== 'all' && inbox.length > 0 && (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="vigil-press mt-[14px] min-h-[36px] cursor-pointer rounded-full border border-[var(--bd)] bg-transparent px-[14px] text-[12.5px] font-semibold text-[var(--tx)] hover:bg-[var(--s2)]"
            >
              Show all
            </button>
          )}
        </div>
      ) : (
        <div className="vigil-card divide-y divide-[var(--bd)] overflow-hidden rounded-[22px]">
          {filtered.map(({ note, origIndex }, idx) => {
            const clickable = Boolean(note.id) || isSearchNotification(note);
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
                  key={`${note.at}-${origIndex}`}
                  type="button"
                  style={staggerStyle}
                  onClick={() => onOpenItem(note.id, origIndex, note)}
                  className={`group anim-stagger-item flex min-h-[58px] w-full cursor-pointer items-start gap-[10px] border-0 px-[16px] py-[12px] text-left transition-colors duration-150 hover:bg-[var(--s2)]/55 sm:px-[18px] ${
                    isUnread ? 'bg-[var(--pl)]/35' : 'bg-transparent'
                  }`}
                >
                  {content}
                </button>
              );
            }

            return (
              <div
                key={`${note.at}-${origIndex}`}
                style={staggerStyle}
                onClick={() => {
                  if (isUnread && onMarkRead) onMarkRead(origIndex);
                }}
                className={`anim-stagger-item flex min-h-[58px] items-start gap-[10px] px-[16px] py-[12px] sm:px-[18px] ${
                  isUnread ? 'cursor-pointer bg-[var(--pl)]/35 hover:bg-[var(--pl)]/50' : ''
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
