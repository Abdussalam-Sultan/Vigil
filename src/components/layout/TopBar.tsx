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
    <header className="sticky top-0 z-20 -mx-[16px] mb-[18px] flex min-h-[52px] items-center justify-between gap-6 border-b border-[var(--bd)] bg-[var(--nav-bg)] px-[16px] py-[6px] backdrop-blur-md transition-colors duration-200 lg:static lg:mx-0 lg:mb-[26px] lg:min-h-[56px] lg:bg-transparent lg:px-0 lg:py-0 lg:pb-[10px] lg:backdrop-blur-none">
      {/* Zone 1: Brand wordmark */}
      <button
        type="button"
        onClick={() => onSelectTab('today')}
        className="vigil-press font-display flex min-h-[40px] cursor-pointer items-center border-0 bg-transparent p-0 text-[21px] font-bold tracking-[-0.035em] text-[var(--tx)] whitespace-nowrap shrink-0 hover:opacity-80"
      >
        Vigil
      </button>

      {/* Zone 2: Clean 4-item desktop nav */}
      <nav
        aria-label="Desktop navigation"
        className="hidden items-center gap-[28px] lg:flex"
      >
        {DESKTOP_NAV.map(({ key, label }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectTab(key)}
              aria-current={isActive ? 'page' : undefined}
              className={`group relative flex min-h-[42px] cursor-pointer items-center gap-[6px] border-0 bg-transparent px-0 py-[6px] text-[14px] whitespace-nowrap shrink-0 transition-colors duration-150 ${
                isActive
                  ? 'font-semibold text-[var(--tx)]'
                  : 'font-medium text-[var(--mu)] hover:text-[var(--tx)]'
              }`}
            >
              <span>{label}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="anim-tab-line absolute right-0 -bottom-[11px] left-0 h-[2px] rounded-full bg-[var(--pr)]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Cancel (when scanning) + Inbox bell (all sizes) + Desktop Add link */}
      <div className="flex items-center gap-[8px] shrink-0">
        {busy && (
          <button
            type="button"
            onClick={onCancelScan}
            aria-label="Cancel search"
            className="vigil-press anim-pop inline-flex min-h-[36px] cursor-pointer items-center gap-[6px] rounded-[10px] border border-[var(--bd)] bg-[var(--s)] px-[11px] text-[12.5px] font-semibold text-[var(--mu)] whitespace-nowrap shrink-0 hover:border-[var(--rd)]/50 hover:text-[var(--rd)]"
          >
            <Loader2 className="h-[13px] w-[13px] animate-spin text-[var(--pr)]" />
            <span>Cancel</span>
          </button>
        )}

        {/* Header Inbox / Notifications Bell (all screen sizes) */}
        <button
          type="button"
          onClick={() => onSelectTab('inbox')}
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
          title="Notifications"
          className={`vigil-press relative flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-[10px] border transition-colors ${
            activeTab === 'inbox'
              ? 'border-[var(--pr)] bg-[var(--pl)] text-[var(--pr)]'
              : 'border-transparent bg-transparent text-[var(--tx)] hover:bg-[var(--s2)] lg:border-[var(--bd)] lg:bg-[var(--s)] lg:hover:border-[var(--bd-strong)] lg:hover:bg-[var(--s)]'
          }`}
        >
          <Bell
            className="h-[17px] w-[17px]"
            strokeWidth={activeTab === 'inbox' ? 2.15 : 1.85}
          />
          {unreadCount > 0 && (
            <span className="tabular-nums anim-pop absolute top-[4px] right-[4px] flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[var(--rd)] px-[3.5px] text-[9.5px] font-bold leading-none text-white ring-2 ring-[var(--s)]">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {/* Desktop primary action */}
        <button
          type="button"
          onClick={onOpenAddUrl}
          className="vigil-press hidden min-h-[38px] cursor-pointer items-center gap-[6px] rounded-[10px] border-0 bg-[var(--pr)] px-[14px] py-[7px] text-[13.5px] font-semibold text-[var(--pt)] whitespace-nowrap shrink-0 hover:opacity-90 lg:inline-flex"
        >
          <Plus className="h-[15px] w-[15px]" strokeWidth={2.3} />
          <span>Add link</span>
        </button>
      </div>
    </header>
  );
}
