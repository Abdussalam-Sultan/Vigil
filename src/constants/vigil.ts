import type {
  ApplicationSort,
  DiscoverySource,
  OpportunityStatus,
  OpportunityTier,
  SearchCadence,
  VigilState,
} from '../types/vigil';

export const STORAGE_KEY = 'vigil.v2';
export const LEGACY_STORAGE_KEY = 'vigil.v1';

export const KINDS = [
  'Scholarships',
  'Internships',
  'SIWES placements',
  'Fellowships',
  'Grants',
  'Competitions',
  'Hackathons',
  'Graduate programmes',
  'Entry-level jobs',
  'Research opportunities',
] as const;

export const LEVELS = ['Undergraduate', 'Masters', 'PhD', 'Any'] as const;

export const DESTINATIONS = [
  'Nigeria',
  'UK',
  'Europe',
  'USA/Canada',
  'Asia',
  'Anywhere',
] as const;

export const CADENCE_OPTIONS: { key: SearchCadence; label: string }[] = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekdays', label: 'Weekdays' },
  { key: 'weekly', label: 'Weekly' },
];

export const APPLICATION_FILTERS: { key: 'all' | OpportunityStatus; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'need', label: 'Needs you' },
  { key: 'ready', label: 'Ready' },
  { key: 'done', label: 'Submitted' },
  { key: 'new', label: 'Waiting' },
  { key: 'skip', label: 'Skipped' },
];

export const APPLICATION_SORTS: { key: ApplicationSort; label: string }[] = [
  { key: 'deadline', label: 'Urgent deadline' },
  { key: 'match', label: 'Highest fit' },
  { key: 'recent', label: 'Recently added' },
];

export const DEFAULT_SOURCES: DiscoverySource[] = [
  {
    id: 'src_chevening',
    name: 'Chevening Scholarships',
    url: 'https://www.chevening.org/scholarships/',
    enabled: true,
  },
  {
    id: 'src_daad',
    name: 'DAAD Database',
    url: 'https://www.daad.de/en/',
    enabled: true,
  },
  {
    id: 'src_google',
    name: 'Google Build Your Future',
    url: 'https://buildyourfuture.withgoogle.com/scholarships',
    enabled: true,
  },
  {
    id: 'src_erasmus',
    name: 'Erasmus Mundus Catalogue',
    url: 'https://erasmus-plus.ec.europa.eu/',
    enabled: true,
  },
  {
    id: 'src_commonwealth',
    name: 'Commonwealth Scholarships',
    url: 'https://cscuk.fcdo.gov.uk/scholarships/',
    enabled: true,
  },
  {
    id: 'src_itf_siwes',
    name: 'ITF SIWES Nigeria',
    url: 'https://www.siwes.itf.gov.ng/',
    enabled: true,
  },
  {
    id: 'src_nitda',
    name: 'NITDA Opportunities',
    url: 'https://nitda.gov.ng/',
    enabled: true,
  },
  {
    id: 'src_tef',
    name: 'Tony Elumelu Foundation',
    url: 'https://www.tonyelumelufoundation.org/',
    enabled: true,
  },
  {
    id: 'src_microsoft',
    name: 'Microsoft University Careers',
    url: 'https://careers.microsoft.com/students/',
    enabled: true,
  },
  {
    id: 'src_cern',
    name: 'CERN Openlab & Students',
    url: 'https://careers.cern/students',
    enabled: true,
  },
];

export interface ProfileFieldDef {
  key: string;
  label: string;
  type?: 'text' | 'email' | 'tel';
  placeholder?: string;
}

export const PROFILE_FIELDS: ProfileFieldDef[] = [
  { key: 'name', label: 'Full name' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'phone', label: 'Phone', type: 'tel' },
  { key: 'country', label: 'Country' },
  { key: 'school', label: 'University or school' },
  { key: 'course', label: 'Course and year' },
  { key: 'gpa', label: 'GPA or class of degree' },
];

export const SCAN_MESSAGES = [
  'Reading your profile…',
  'Searching official sources…',
  'Checking eligibility…',
  'Ranking by fit…',
] as const;

export const PREP_STEPS = [
  'Reading the requirements',
  'Matching your profile',
  'Writing your statement',
  'Final check',
] as const;

export const TIER_LABELS: Record<OpportunityTier, string> = {
  strong: 'Strong match',
  good: 'Good match',
  stretch: 'Stretch',
};

export const STATUS_LABELS: Record<OpportunityStatus, string> = {
  ready: 'Ready',
  need: 'Needs you',
  done: 'Submitted',
  skip: 'Skipped',
  busy: 'Working',
  new: 'Waiting',
};

export const INITIAL_STATE: VigilState = {
  ob: 0,
  done: false,
  p: {},
  docs: [],
  extra: [],
  essays: [],
  referees: [],
  awards: [],
  sources: DEFAULT_SOURCES,
  cadence: 'daily',
  minMatch: 70,
  kinds: ['Scholarships'],
  level: 'Undergraduate',
  dest: [],
  q: '',
  cap: 3,
  time: '08:00',
  notif: false,
  theme: 'auto',
  items: [],
  inbox: [],
  last: '',
  rem: '',
  autoRunWhenReady: true,
};
