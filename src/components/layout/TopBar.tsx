interface TopBarProps {
  busy: boolean;
  unreadCount: number;
  onOpenInbox: () => void;
  onLogoClick: () => void;
}

export function TopBar({ busy, unreadCount, onOpenInbox, onLogoClick }: TopBarProps) {
  return (
    <header className="mb-[14px] flex items-center justify-between">
      <button
        type="button"
        onClick={onLogoClick}
        className="font-display flex cursor-pointer items-center gap-[10px] border-0 bg-transparent p-0 text-[21px] font-bold tracking-[-0.02em] text-[var(--tx)] whitespace-nowrap shrink-0"
      >
        <span
          className={`inline-block h-[12px] w-[12px] rounded-full bg-[var(--pr)] shadow-[0_0_0_4px_var(--pl)] transition-shadow ${
            busy ? 'anim-pulse-dot' : ''
          }`}
        />
        Vigil
      </button>

      <button
        type="button"
        onClick={onOpenInbox}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        className="vigil-card relative flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full border-0 text-[16px] text-[var(--tx)] transition-transform duration-150 hover:scale-[1.04] active:scale-[0.95]"
      >
        <span aria-hidden="true" className="leading-none">
          🔔
        </span>
        {unreadCount > 0 && (
          <span className="tabular-nums absolute -top-[2px] -right-[2px] rounded-full bg-[var(--rd)] px-[6px] py-[1px] text-[10px] font-semibold leading-[14px] text-white anim-pop">
            {unreadCount}
          </span>
        )}
      </button>
    </header>
  );
}
