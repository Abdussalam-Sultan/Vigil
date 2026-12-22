import type { TabKey } from '../../types/vigil';

interface BottomTabsProps {
  activeTab: TabKey;
  unreadCount: number;
  onSelect: (tab: TabKey) => void;
}

const TABS: { key: TabKey; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'pipe', label: 'Applications' },
  { key: 'inbox', label: 'Inbox' },
  { key: 'me', label: 'Profile' },
];

function TabIcon({ tab }: { tab: TabKey }) {
  switch (tab) {
    case 'today':
      return (
        <svg viewBox="0 0 24 24" className="h-[24px] w-[24px] fill-none stroke-current" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
        </svg>
      );
    case 'pipe':
      return (
        <svg viewBox="0 0 24 24" className="h-[24px] w-[24px] fill-none stroke-current" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 6h16M4 12h16M4 18h10" />
        </svg>
      );
    case 'inbox':
      return (
        <svg viewBox="0 0 24 24" className="h-[24px] w-[24px] fill-none stroke-current" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" />
        </svg>
      );
    case 'me':
      return (
        <svg viewBox="0 0 24 24" className="h-[24px] w-[24px] fill-none stroke-current" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
        </svg>
      );
  }
}

export function BottomTabs({ activeTab, unreadCount, onSelect }: BottomTabsProps) {
  return (
    <nav
      aria-label="Main navigation"
      className="pb-safe-bar fixed right-0 bottom-0 left-0 z-20 flex justify-center border-t border-[var(--bd)] bg-[var(--nav-bg)] px-[8px] pt-[6px] backdrop-blur-md transition-colors duration-200"
    >
      <div className="flex w-full max-w-[560px] lg:max-w-[960px]">
        {TABS.map(({ key, label }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[48px] flex-1 cursor-pointer flex-col items-center justify-center gap-[2px] border-0 bg-transparent py-[6px] text-[11.5px] whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.94] ${
                isActive
                  ? 'font-semibold text-[var(--pr)]'
                  : 'font-medium text-[var(--mu)] hover:text-[var(--tx)]'
              }`}
            >
              <TabIcon tab={key} />
              <span>{label}</span>
              {key === 'inbox' && unreadCount > 0 && (
                <span className="tabular-nums absolute top-[2px] right-[26%] rounded-full bg-[var(--rd)] px-[6px] py-[1px] text-[10px] font-semibold leading-[14px] text-white">
                  {unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
