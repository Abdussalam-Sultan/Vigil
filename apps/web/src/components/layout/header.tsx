import { useQuery } from '@tanstack/react-query';
import { Menu } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { Badge } from '@/components/ui';
import { ALL_NAV_ITEMS } from '@/config/navigation';
import { fetchApiHealth } from '@/lib/api-client';

export interface HeaderProps {
  onOpenMobileNav: () => void;
}

export function Header({ onOpenMobileNav }: HeaderProps) {
  const { pathname } = useLocation();
  const current = ALL_NAV_ITEMS.find((item) =>
    item.to === '/' ? pathname === '/' : pathname.startsWith(item.to),
  );

  const healthQuery = useQuery({
    queryKey: ['api-health'],
    queryFn: fetchApiHealth,
    retry: false,
    staleTime: 60_000,
  });

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-line bg-surface/95 px-4 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:bg-surface-muted lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold text-ink">
            {current?.label ?? 'Opportunity Agent'}
          </h1>
          {current?.description ? (
            <p className="hidden truncate text-xs text-ink-muted sm:block">
              {current.description}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {healthQuery.isPending ? (
          <Badge variant="neutral">Checking API…</Badge>
        ) : healthQuery.isSuccess ? (
          <Badge variant="primary">API reachable</Badge>
        ) : (
          <Badge variant="accent">API offline</Badge>
        )}
      </div>
    </header>
  );
}
