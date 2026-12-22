import type { InboxNotification } from '../../types/vigil';

interface InboxViewProps {
  inbox: InboxNotification[];
  onOpenItem: (id?: string) => void;
  onClearInbox: () => void;
}

export function InboxView({ inbox, onOpenItem, onClearInbox }: InboxViewProps) {
  return (
    <div className="anim-fade-up">
      <h1 className="font-display mb-[4px] text-[30px] font-bold">Inbox</h1>
      <p className="mb-[18px] text-[var(--mu)]">
        Alerts, reminders and requests from Vigil.
      </p>

      {inbox.length === 0 ? (
        <div className="vigil-card rounded-[26px] px-[16px] py-[32px] text-center text-[var(--mu)]">
          <p className="m-0">No alerts yet.</p>
        </div>
      ) : (
        <>
          <div className="vigil-card mb-[14px] overflow-hidden rounded-[22px]">
            {inbox.map((note, idx) => (
              <div
                key={`${note.at}-${idx}`}
                role={note.id ? 'button' : undefined}
                tabIndex={note.id ? 0 : undefined}
                onClick={() => note.id && onOpenItem(note.id)}
                onKeyDown={(e) => {
                  if (note.id && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onOpenItem(note.id);
                  }
                }}
                className={`flex items-center gap-[12px] px-[16px] py-[14px] transition-colors duration-150 ${
                  note.id ? 'cursor-pointer hover:bg-[var(--bg)]/60' : ''
                } ${idx < inbox.length - 1 ? 'border-b border-[var(--bd)]' : ''}`}
              >
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-[16px] font-bold text-[var(--tx)]">
                    {note.t}
                  </h3>
                  <p className="m-0 text-[13px] text-[var(--mu)] [overflow-wrap:anywhere]">
                    {note.b}
                  </p>
                  <p className="m-0 mt-[2px] text-[12px] text-[var(--mu)]/85">
                    {note.at}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-[16px] flex gap-[10px]">
            <button
              type="button"
              onClick={onClearInbox}
              className="flex-1 cursor-pointer rounded-[16px] border-[1.5px] border-[var(--bd)] bg-transparent p-[10px] text-center text-[14px] font-semibold text-[var(--tx)] transition-all duration-150 hover:bg-[var(--s2)] active:scale-[0.97]"
            >
              Clear inbox
            </button>
          </div>
        </>
      )}
    </div>
  );
}
