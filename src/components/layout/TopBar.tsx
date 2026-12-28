import { Bell, Compass, Loader2, Plus } from 'lucide-react';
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
    <header className="sticky top-0 z-20 -mx-[16px] mb-[20px] flex h-[60px] items-center justify-between gap-6 border-b border-[var(--bd)] bg-[var(--nav-bg)] px-[16px] backdrop-blur-md transition-colors duration-200 lg:static lg:mx-0 lg:mb-[30px] lg:h-[66px] lg:border-b-0 lg:bg-transparent lg:px-0 lg:backdrop-blur-none">
      {/* Zone 1: Brand mark & wordmark */}
      <button
        type="button"
        onClick={() => onSelectTab('today')}
        className="vigil-press font-display flex h-[42px] cursor-pointer items-center gap-[9px] border-0 bg-transparent p-0 text-[20px] font-bold tracking-[-0.03em] text-[var(--tx)] whitespace-nowrap shrink-0 hover:opacity-85"
      >
        <span
          aria-hidden="true"
          className="flex h-[32px] w-[32px] items-center justify-center rounded-[11px] bg-[var(--pr)] text-[var(--pt)] shadow-xs"
        >
          <Compass className="h-[18px] w-[18px]" strokeWidth={2.2} />
        </span>
        <span>Vigil</span>
      </button>

      {/* Zone 2: Friendly rounded desktop nav capsule */}
      <nav
        aria-label="Desktop navigation"
        className="hidden items-center gap-[4px] rounded-full border border-[var(--bd)] bg-[var(--s)] p-[4px] lg:flex"
        style={{ boxShadow: 'var(--sh)' }}
      >
        {DESKTOP_NAV.map(({ key, label }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectTab(key)}
              aria-current={isActive ? 'page' : undefined}
              className={`vigil-press flex h-[36px] cursor-pointer items-center rounded-full border-0 px-[16px] text-[13.5px] whitespace-nowrap shrink-0 transition-all duration-150 ${
                isActive
                  ? 'bg-[var(--pl)] font-semibold text-[var(--pr)]'
                  : 'bg-transparent font-medium text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]'
              }`}
            >
              <span>{label}</span>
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
            className="vigil-press anim-pop inline-flex h-[38px] cursor-pointer items-center gap-[6px] rounded-full border border-[var(--bd)] bg-[var(--s)] px-[13px] text-[12.5px] font-semibold text-[var(--mu)] whitespace-nowrap shrink-0 hover:border-[var(--rd)]/40 hover:text-[var(--rd)]"
          >
            <Loader2 className="h-[13.5px] w-[13.5px] animate-spin text-[var(--pr)]" />
            <span>Stop</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onSelectTab('inbox')}
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
          title="Notifications"
          className={`vigil-press relative flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full border transition-colors ${
            activeTab === 'inbox'
              ? 'border-[var(--pr)]/30 bg-[var(--pl)] text-[var(--pr)]'
              : 'border-transparent bg-transparent text-[var(--mu)] hover:border-[var(--bd)] hover:bg-[var(--s)] hover:text-[var(--tx)]'
          }`}
        >
          <Bell
            className="h-[18px] w-[18px]"
            strokeWidth={activeTab === 'inbox' ? 2.15 : 1.8}
          />
          {unreadCount > 0 && (
            <span className="tabular-nums anim-pop absolute top-[5px] right-[5px] flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[var(--rd)] px-[3px] text-[9.5px] font-bold leading-none text-white ring-2 ring-[var(--bg)]">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenAddUrl}
          className="vigil-press hidden h-[40px] cursor-pointer items-center gap-[6px] rounded-full border-0 bg-[var(--pr)] px-[18px] text-[13.5px] font-semibold text-[var(--pt)] whitespace-nowrap shrink-0 shadow-xs hover:opacity-92 lg:inline-flex"
        >
          <Plus className="h-[15px] w-[15px]" strokeWidth={2.4} />
          <span>Add link</span>
        </button>
      </div>
    </header>
  );
}
