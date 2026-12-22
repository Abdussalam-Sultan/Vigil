import { Bell, Loader2 } from 'lucide-react';

interface TopBarProps {
  busy: boolean;
  unreadCount: number;
  onOpenInbox: () => void;
  onLogoClick: () => void;
}

export function TopBar({ busy, unreadCount, onOpenInbox, onLogoClick }: TopBarProps) {
  return (
    <header className="mb-[14px] flex min-h-[48px] items-center justify-between gap-[12px]">
      <button
        type="button"
        onClick={onLogoClick}
        className="font-display flex min-h-[44px] cursor-pointer items-center gap-[9px] border-0 bg-transparent p-0 text-[22px] font-bold tracking-[-0.025em] text-[var(--tx)] whitespace-nowrap shrink-0"
      >
        <span>Vigil</span>
        {busy && (
          <Loader2
            aria-label="Searching"
            className="h-[16px] w-[16px] animate-spin text-[var(--pr)]"
          />
        )}
      </button>

      <button
        type="button"
        onClick={onOpenInbox}
        aria-label={unreadCount > 0 ? `Inbox, ${unreadCount} unread` : 'Inbox'}
        className="relative flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full border-0 bg-[var(--s)] text-[var(--tx)] shadow-[var(--sh)] transition-transform duration-150 hover:bg-[var(--s2)]/70 active:scale-[0.94] lg:shadow-none lg:bg-transparent lg:hover:bg-[var(--s2)]/70"
      >
        <Bell className="h-[20px] w-[20px]" strokeWidth={1.9} />
        {unreadCount > 0 && (
          <span className="tabular-nums anim-pop absolute top-[4px] right-[4px] flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[var(--rd)] px-[4px] text-[10px] font-bold leading-none text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
    </header>
  );
}
