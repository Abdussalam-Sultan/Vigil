import { Inbox, Layers, Search, Sun, User } from 'lucide-react';
import type { TabKey } from '../../types/vigil';

interface BottomTabsProps {
  activeTab: TabKey;
  unreadCount: number;
  onSelect: (tab: TabKey) => void;
}

const TABS: { key: TabKey; label: string; Icon: typeof Sun }[] = [
  { key: 'today', label: 'Today', Icon: Sun },
  { key: 'search', label: 'Search', Icon: Search },
  { key: 'pipe', label: 'Apps', Icon: Layers },
  { key: 'inbox', label: 'Inbox', Icon: Inbox },
  { key: 'me', label: 'Profile', Icon: User },
];

export function BottomTabs({ activeTab, unreadCount, onSelect }: BottomTabsProps) {
  return (
    <nav
      aria-label="Main navigation"
      className="pb-safe-bar fixed right-0 bottom-0 left-0 z-20 flex justify-center border-t border-[var(--bd)]/80 bg-[var(--nav-surface)] px-[6px] pt-[8px] backdrop-blur-md transition-colors duration-200 lg:hidden"
    >
      <div className="grid w-full max-w-[560px] grid-cols-5">
        {TABS.map(({ key, label, Icon }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-[4px] border-0 bg-transparent px-[4px] py-[4px] text-[11px] whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.9] ${
                isActive
                  ? 'font-semibold text-[var(--pr)]'
                  : 'font-medium text-[var(--mu)] hover:text-[var(--tx)]'
              }`}
            >
              <span
                key={isActive ? `${key}-on` : `${key}-off`}
                aria-hidden="true"
                className={`relative flex items-center justify-center ${
                  isActive ? 'anim-nav-icon' : ''
                }`}
              >
                <Icon
                  className="h-[21px] w-[21px] transition-colors duration-150"
                  strokeWidth={isActive ? 2.25 : 1.75}
                />
                {key === 'inbox' && unreadCount > 0 && (
                  <span className="tabular-nums anim-pop absolute -top-[5px] -right-[9px] flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[var(--rd)] px-[3.5px] text-[9px] font-bold leading-none text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </span>
              <span className="leading-none tracking-[-0.01em] transition-colors duration-150">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
