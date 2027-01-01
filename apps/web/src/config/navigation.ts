import { APP_ROUTES } from '@opportunity-agent/shared';
import {
  Bot,
  CheckCircle2,
  Compass,
  FileCheck2,
  LayoutDashboard,
  Settings,
  UserCircle2,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  description: string;
  to: string;
  icon: LucideIcon;
}

export const PRIMARY_NAV_ITEMS: NavItem[] = [
  {
    label: 'Overview',
    description: 'Platform workspace and milestone status',
    to: APP_ROUTES.dashboard,
    icon: LayoutDashboard,
  },
  {
    label: 'Opportunities',
    description: 'Scholarships, internships, SIWES, fellowships, grants and jobs',
    to: APP_ROUTES.opportunities,
    icon: Compass,
  },
  {
    label: 'Eligibility',
    description: 'Criteria matching and fit assessment queue',
    to: APP_ROUTES.eligibility,
    icon: CheckCircle2,
  },
  {
    label: 'Applications',
    description: 'Draft approvals, submission authorisation and tracker',
    to: APP_ROUTES.applications,
    icon: FileCheck2,
  },
  {
    label: 'Local Agent',
    description: 'Local Playwright browser workflow runner',
    to: APP_ROUTES.localAgent,
    icon: Bot,
  },
];

export const SECONDARY_NAV_ITEMS: NavItem[] = [
  {
    label: 'Profile',
    description: 'Applicant details and opportunity preferences',
    to: APP_ROUTES.profile,
    icon: UserCircle2,
  },
  {
    label: 'Settings',
    description: 'Automation schedule and environment status',
    to: APP_ROUTES.settings,
    icon: Settings,
  },
];

export const ALL_NAV_ITEMS: NavItem[] = [...PRIMARY_NAV_ITEMS, ...SECONDARY_NAV_ITEMS];
