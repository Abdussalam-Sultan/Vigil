import { APP_ROUTES } from '@opportunity-agent/shared';
import { createBrowserRouter } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { ApplicationsPage } from '@/pages/applications-page';
import { DashboardPage } from '@/pages/dashboard-page';
import { EligibilityPage } from '@/pages/eligibility-page';
import { LocalAgentPage } from '@/pages/local-agent-page';
import { NotFoundPage } from '@/pages/not-found-page';
import { OpportunitiesPage } from '@/pages/opportunities-page';
import { ProfilePage } from '@/pages/profile-page';
import { SettingsPage } from '@/pages/settings-page';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: APP_ROUTES.opportunities, element: <OpportunitiesPage /> },
      { path: APP_ROUTES.eligibility, element: <EligibilityPage /> },
      { path: APP_ROUTES.applications, element: <ApplicationsPage /> },
      { path: APP_ROUTES.localAgent, element: <LocalAgentPage /> },
      { path: APP_ROUTES.profile, element: <ProfilePage /> },
      { path: APP_ROUTES.settings, element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
