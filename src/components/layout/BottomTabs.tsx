import { Compass, Layers, Search, User } from 'lucide-react';
import type { TabKey } from '../../types/vigil';

interface BottomTabsProps {
  activeTab: TabKey;
  onSelect: (tab: TabKey) => void;
}

const TABS: { key: TabKey; label: string; Icon: typeof Compass }[] = [
  { key: 'today', label: 'Matches', Icon: Compass },
  { key: 'search', label: 'Search', Icon: Search },
  { key: 'pipe', label: 'Apps', Icon: Layers },
  { key: 'me', label: 'Profile', Icon: User },
];

export function BottomTabs({ activeTab, onSelect }: BottomTabsProps) {
  return (
    <nav
      aria-label="Main navigation"
      className="pb-safe-bar fixed right-0 bottom-0 left-0 z-20 flex justify-center border-t border-[var(--bd)] bg-[var(--nav-surface)] px-[6px] pt-[6px] backdrop-blur-md transition-colors duration-200 lg:hidden"
    >
      <div className="grid w-full max-w-[560px] grid-cols-4">
        {TABS.map(({ key, label, Icon }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-[3px] border-0 bg-transparent px-[4px] py-[4px] text-[10.5px] whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.94] ${
                isActive
                  ? 'font-semibold text-[var(--pr)]'
                  : 'font-medium text-[var(--mu)] hover:text-[var(--tx)]'
              }`}
            >
              <span
                key={isActive ? `${key}-on` : `${key}-off`}
                aria-hidden="true"
                className={`flex h-[30px] items-center justify-center rounded-full px-[16px] transition-colors duration-150 ${
                  isActive ? 'anim-nav-icon bg-[var(--pl)]' : 'bg-transparent'
                }`}
              >
                <Icon
                  className="h-[19px] w-[19px] transition-colors duration-150"
                  strokeWidth={isActive ? 2.2 : 1.8}
                />
              </span>
              <span className="leading-none tracking-[-0.005em] transition-colors duration-150">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
