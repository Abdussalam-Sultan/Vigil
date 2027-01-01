import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { ErrorBoundary } from '@/components/ui';
import { Header } from './header';
import { MobileNav } from './mobile-nav';
import { Sidebar } from './sidebar';

export function AppShell() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <div className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64">
        <Sidebar />
      </div>

      <MobileNav
        open={mobileNavOpen}
        onClose={() => {
          setMobileNavOpen(false);
        }}
      />

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <Header
          onOpenMobileNav={() => {
            setMobileNavOpen(true);
          }}
        />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
