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
      className="pb-safe-bar fixed right-0 bottom-0 left-0 z-20 flex justify-center border-t border-[var(--bd)] bg-[var(--nav-bg)] px-[6px] pt-[6px] backdrop-blur-md transition-colors duration-200 lg:hidden"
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
              className={`relative flex min-h-[52px] cursor-pointer flex-col items-center justify-center gap-[3px] rounded-[14px] border-0 bg-transparent px-[4px] py-[6px] text-[11px] whitespace-nowrap shrink-0 transition-colors duration-150 active:scale-[0.95] ${
                isActive
                  ? 'font-semibold text-[var(--pr)]'
                  : 'font-medium text-[var(--mu)] hover:text-[var(--tx)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`mb-[1px] flex h-[28px] w-[44px] items-center justify-center rounded-full transition-colors duration-150 ${
                  isActive ? 'bg-[var(--pl)]' : 'bg-transparent'
                }`}
              >
                <Icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.2 : 1.85} />
              </span>
              <span>{label}</span>
              {key === 'inbox' && unreadCount > 0 && (
                <span className="tabular-nums absolute top-[5px] left-[calc(50%+10px)] flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-[var(--rd)] px-[4px] text-[9.5px] font-bold leading-none text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
