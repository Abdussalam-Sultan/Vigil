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
  { key: 'today', label: 'Matches' },
  { key: 'search', label: 'Search' },
  { key: 'pipe', label: 'Applications' },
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
    <header className="sticky top-0 z-20 -mx-[16px] mb-[20px] flex h-[54px] items-center justify-between gap-8 border-b border-[var(--bd)] bg-[var(--nav-bg)] px-[16px] backdrop-blur-md transition-colors duration-200 lg:static lg:mx-0 lg:mb-[32px] lg:h-[60px] lg:bg-transparent lg:px-0 lg:backdrop-blur-none">
      {/* Zone 1: Brand wordmark */}
      <button
        type="button"
        onClick={() => onSelectTab('today')}
        className="vigil-press font-display flex h-[40px] cursor-pointer items-center border-0 bg-transparent p-0 text-[20px] font-bold tracking-[-0.035em] text-[var(--tx)] whitespace-nowrap shrink-0 hover:opacity-75"
      >
        Vigil
      </button>

      {/* Zone 2: Clean 4-item desktop nav */}
      <nav
        aria-label="Desktop navigation"
        className="hidden h-full items-center gap-[32px] lg:flex"
      >
        {DESKTOP_NAV.map(({ key, label }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectTab(key)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex h-full cursor-pointer items-center border-0 bg-transparent px-0 text-[14px] whitespace-nowrap shrink-0 transition-colors duration-150 ${
                isActive
                  ? 'font-semibold text-[var(--tx)]'
                  : 'font-medium text-[var(--mu)] hover:text-[var(--tx)]'
              }`}
            >
              <span>{label}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="anim-tab-line absolute right-0 -bottom-[1px] left-0 h-[2px] bg-[var(--tx)]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Cancel (when scanning) + Inbox bell + primary Add link */}
      <div className="flex items-center gap-[8px] shrink-0">
        {busy && (
          <button
            type="button"
            onClick={onCancelScan}
            aria-label="Cancel search"
            className="vigil-press anim-pop inline-flex h-[36px] cursor-pointer items-center gap-[6px] rounded-[8px] border border-[var(--bd)] bg-[var(--s)] px-[11px] text-[12.5px] font-medium text-[var(--mu)] whitespace-nowrap shrink-0 hover:border-[var(--rd)]/40 hover:text-[var(--rd)]"
          >
            <Loader2 className="h-[13px] w-[13px] animate-spin text-[var(--pr)]" />
            <span>Stop</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onSelectTab('inbox')}
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
          title="Notifications"
          className={`vigil-press relative flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-[8px] border-0 transition-colors ${
            activeTab === 'inbox'
              ? 'bg-[var(--pl)] text-[var(--pr)]'
              : 'bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]'
          }`}
        >
          <Bell
            className="h-[17px] w-[17px]"
            strokeWidth={activeTab === 'inbox' ? 2.1 : 1.75}
          />
          {unreadCount > 0 && (
            <span className="tabular-nums anim-pop absolute top-[4px] right-[4px] flex h-[14px] min-w-[14px] items-center justify-center rounded-full bg-[var(--rd)] px-[3px] text-[9px] font-bold leading-none text-white ring-2 ring-[var(--bg)]">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenAddUrl}
          className="vigil-press hidden h-[36px] cursor-pointer items-center gap-[6px] rounded-[8px] border-0 bg-[var(--pr)] px-[14px] text-[13px] font-semibold text-[var(--pt)] whitespace-nowrap shrink-0 hover:opacity-90 lg:inline-flex"
        >
          <Plus className="h-[14px] w-[14px]" strokeWidth={2.25} />
          <span>Add link</span>
        </button>
      </div>
    </header>
  );
}
