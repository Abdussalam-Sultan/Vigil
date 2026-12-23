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
    <header className="sticky top-0 z-20 -mx-[16px] mb-[16px] flex min-h-[52px] items-center justify-between gap-6 border-b border-[var(--bd)]/70 bg-[var(--nav-bg)] px-[16px] py-[6px] backdrop-blur-md transition-colors duration-200 lg:static lg:mx-0 lg:mb-[22px] lg:min-h-[56px] lg:bg-transparent lg:px-0 lg:py-0 lg:pb-[10px] lg:backdrop-blur-none">
      {/* Zone 1: Single-line brand wordmark */}
      <button
        type="button"
        onClick={() => onSelectTab('today')}
        className="vigil-press font-display flex min-h-[40px] cursor-pointer items-center border-0 bg-transparent p-0 text-[22px] font-bold tracking-[-0.035em] text-[var(--tx)] whitespace-nowrap shrink-0 hover:opacity-80"
      >
        Vigil
      </button>

      {/* Zone 2: Clean desktop single-line text navigation */}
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
                  ? 'font-semibold text-[var(--pr)]'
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
                  className="anim-tab-line absolute right-0 -bottom-[11px] left-0 h-[2px] rounded-full bg-[var(--pr)]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Compact live cancel + single primary desktop action / mobile bell */}
      <div className="flex items-center gap-[8px] shrink-0">
        {busy && (
          <button
            type="button"
            onClick={onCancelScan}
            aria-label="Cancel search"
            className="vigil-press anim-pop inline-flex min-h-[36px] cursor-pointer items-center gap-[6px] rounded-[10px] border border-[var(--bd)] bg-[var(--s)] px-[10px] text-[12.5px] font-semibold text-[var(--mu)] whitespace-nowrap shrink-0 hover:border-[var(--rd)]/45 hover:text-[var(--rd)]"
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
          className="vigil-press relative flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[var(--tx)] transition-colors hover:bg-[var(--s2)]/70 lg:hidden"
        >
          <Bell
            className={`h-[20px] w-[20px] ${activeTab === 'inbox' ? 'text-[var(--pr)]' : ''}`}
            strokeWidth={activeTab === 'inbox' ? 2.2 : 1.8}
          />
          {unreadCount > 0 && (
            <span className="tabular-nums anim-pop absolute top-[5px] right-[5px] flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[var(--rd)] px-[3.5px] text-[9.5px] font-bold leading-none text-white">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {/* Desktop primary action */}
        <button
          type="button"
          onClick={onOpenAddUrl}
          className="vigil-press hidden min-h-[40px] cursor-pointer items-center gap-[6px] rounded-[11px] border-0 bg-[var(--pr)] px-[15px] py-[8px] text-[13.5px] font-semibold text-[var(--pt)] whitespace-nowrap shrink-0 hover:opacity-92 lg:inline-flex"
        >
          <Plus className="h-[15px] w-[15px]" strokeWidth={2.4} />
          <span>Add link</span>
        </button>
      </div>
    </header>
  );
}
