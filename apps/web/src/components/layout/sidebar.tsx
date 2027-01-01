import { APP_NAME } from '@opportunity-agent/shared';
import { NavLink } from 'react-router-dom';
import { PRIMARY_NAV_ITEMS, SECONDARY_NAV_ITEMS, type NavItem } from '@/config/navigation';
import { cn } from '@/lib/cn';

function SidebarLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
          isActive
            ? 'bg-forest-soft text-forest'
            : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
        )
      }
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span>{item.label}</span>
    </NavLink>
  );
}

export function Sidebar({ className, onNavigate }: { className?: string; onNavigate?: () => void }) {
  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        'flex h-full w-64 flex-col border-r border-line bg-surface',
        className,
      )}
    >
      <div className="flex h-16 items-center gap-2.5 border-b border-line px-5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest text-sm font-semibold text-white">
          OA
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{APP_NAME}</p>
          <p className="truncate text-xs text-ink-muted">Foundation v0.1</p>
        </div>
      </div>

      <nav className="flex flex-1 flex-col justify-between overflow-y-auto px-3 py-4">
        <div className="flex flex-col gap-1">
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Workspace
          </p>
          {PRIMARY_NAV_ITEMS.map((item) => (
            <SidebarLink key={item.to} item={item} onNavigate={onNavigate} />
          ))}
        </div>

        <div className="mt-6 flex flex-col gap-1 border-t border-line pt-4">
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Account
          </p>
          {SECONDARY_NAV_ITEMS.map((item) => (
            <SidebarLink key={item.to} item={item} onNavigate={onNavigate} />
          ))}
        </div>
      </nav>

      <div className="border-t border-line px-4 py-3">
        <div className="rounded-lg border border-butter-border bg-butter/60 px-3 py-2">
          <p className="text-xs font-semibold text-butter-ink">Human-in-the-loop</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-butter-ink/90">
            Drafts require your approval before submission can be authorised.
          </p>
        </div>
      </div>
    </aside>
  );
}
