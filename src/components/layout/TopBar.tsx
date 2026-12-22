import { Bell, Loader2, Plus } from 'lucide-react';
import type { TabKey } from '../../types/vigil';

interface TopBarProps {
  activeTab: TabKey;
  busy: boolean;
  unreadCount: number;
  onSelectTab: (tab: TabKey) => void;
  onOpenAddUrl: () => void;
  onCancelScan: () => void;
}

const DESKTOP_NAV: Array<{ key: TabKey; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: 'search', label: 'Search' },
  { key: 'pipe', label: 'Applications' },
  { key: 'inbox', label: 'Inbox' },
  { key: 'me', label: 'Profile' },
];

export function TopBar({
  activeTab,
  busy,
  unreadCount,
  onSelectTab,
  onOpenAddUrl,
  onCancelScan,
}: TopBarProps) {
  return (
    <header className="mb-[18px] flex min-h-[52px] items-center justify-between gap-8 border-b border-[var(--bd)]/70 pb-[10px]">
      {/* Zone 1: Single-line brand wordmark */}
      <button
        type="button"
        onClick={() => onSelectTab('today')}
        className="font-display flex min-h-[40px] cursor-pointer items-center border-0 bg-transparent p-0 text-[22px] font-bold tracking-[-0.03em] text-[var(--tx)] whitespace-nowrap shrink-0"
      >
        Vigil
      </button>

      {/* Zone 2: Clean desktop single-line text navigation */}
      <nav
        aria-label="Desktop navigation"
        className="hidden items-center gap-[26px] lg:flex"
      >
        {DESKTOP_NAV.map(({ key, label }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectTab(key)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[40px] cursor-pointer items-center gap-[6px] border-0 bg-transparent px-0 py-[6px] text-[14px] whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'font-semibold text-[var(--tx)]'
                  : 'font-medium text-[var(--mu)] hover:text-[var(--tx)]'
              }`}
            >
              <span>{label}</span>
              {key === 'inbox' && unreadCount > 0 && (
                <span className="tabular-nums text-[12px] font-semibold text-[var(--rd)]">
                  ({unreadCount > 9 ? '9+' : unreadCount})
                </span>
              )}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute right-0 -bottom-[11px] left-0 h-[2px] rounded-full bg-[var(--pr)]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary action (desktop) + compact controls (mobile) */}
      <div className="flex items-center gap-[8px] shrink-0">
        {busy && (
          <button
            type="button"
            onClick={onCancelScan}
            aria-label="Cancel search"
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-[6px] rounded-[10px] border border-[var(--bd)] bg-[var(--s)] px-[10px] text-[12.5px] font-semibold text-[var(--mu)] whitespace-nowrap shrink-0 transition-colors hover:border-[var(--rd)]/50 hover:text-[var(--rd)]"
          >
            <Loader2 className="h-[13px] w-[13px] animate-spin text-[var(--pr)]" />
            <span>Cancel</span>
          </button>
        )}

        {/* Mobile Inbox shortcut */}
        <button
          type="button"
          onClick={() => onSelectTab('inbox')}
          aria-label={unreadCount > 0 ? `Inbox, ${unreadCount} unread` : 'Inbox'}
          className="relative flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full border-0 bg-[var(--s)] text-[var(--tx)] shadow-[var(--sh)] transition-colors hover:bg-[var(--s2)] lg:hidden"
        >
          <Bell className="h-[19px] w-[19px]" strokeWidth={1.9} />
          {unreadCount > 0 && (
            <span className="tabular-nums anim-pop absolute top-[3px] right-[3px] flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-[var(--rd)] px-[4px] text-[10px] font-bold leading-none text-white">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {/* Desktop primary action */}
        <button
          type="button"
          onClick={onOpenAddUrl}
          className="hidden min-h-[40px] cursor-pointer items-center gap-[6px] rounded-[11px] border-0 bg-[var(--pr)] px-[15px] py-[8px] text-[13.5px] font-semibold text-[var(--pt)] whitespace-nowrap shrink-0 transition-opacity hover:opacity-92 active:scale-[0.97] lg:inline-flex"
        >
          <Plus className="h-[15px] w-[15px]" strokeWidth={2.4} />
          <span>Add link</span>
        </button>
      </div>
    </header>
  );
}
