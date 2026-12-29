import type {
  ApplicationSort,
  DiscoverySource,
  OpportunityStatus,
  OpportunityTier,
  SearchCadence,
  VigilState,
  WritingTone,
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
  'Open-source stipends',
  'Apprenticeships',
  'Startup programs',
  'Graduate programmes',
  'Entry-level jobs',
  'Research opportunities',
] as const;

export const DOMAINS = [
  'Software Engineering',
  'AI & Data Science',
  'Cybersecurity',
  'Cloud & DevOps',
  'Embedded & Hardware',
  'Electrical & Mechanical',
  'Product & Design',
  'Research & Academia',
  'Finance & Business',
  'Health & Biotech',
  'Law & Policy',
  'Media & Journalism',
  'Education',
  'Climate & Energy',
  'Arts & Humanities',
] as const;

export const WORK_MODE_OPTIONS = [
  { key: 'any', label: 'Any mode' },
  { key: 'remote', label: 'Remote' },
  { key: 'hybrid', label: 'Hybrid' },
  { key: 'onsite', label: 'On-site' },
] as const;

export const FUNDING_OPTIONS = [
  { key: 'any', label: 'Any pay' },
  { key: 'paid', label: 'Paid' },
  { key: 'fully_funded', label: 'Fully funded' },
  { key: 'stipend', label: 'Stipend / prize' },
] as const;

export const WRITING_TONE_OPTIONS: {
  key: WritingTone;
  label: string;
  description: string;
}[] = [
  { key: 'natural', label: 'Natural', description: 'Grounded, clear, and conversational' },
  { key: 'warm', label: 'Warm', description: 'Approachable and genuine' },
  { key: 'concise', label: 'Concise', description: 'Tight, direct, zero fluff' },
  { key: 'confident', label: 'Confident', description: 'Sharp and assertive without hype' },
  { key: 'academic', label: 'Academic', description: 'Thoughtful and research-ready' },
];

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
  { key: 'hourly', label: 'Continuous (hourly)' },
  { key: 'every_3h', label: 'Every 3 hours' },
  { key: 'every_6h', label: 'Every 6 hours' },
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
  type?: 'text' | 'email' | 'tel' | 'url';
  multiline?: boolean;
  placeholder?: string;
  half?: boolean;
  allowMultiple?: boolean;
}

export interface ProfileSectionDef {
  id: string;
  title: string;
  description: string;
  fields: ProfileFieldDef[];
}

export const PROFILE_SECTIONS: ProfileSectionDef[] = [
  {
    id: 'identity',
    title: 'Personal & location',
    description: 'Used across contact forms and regional eligibility checks.',
    fields: [
      { key: 'name', label: 'Full name', placeholder: 'As on your academic records' },
      { key: 'email', label: 'Email', type: 'email', placeholder: 'you@university.edu', half: true, allowMultiple: true },
      { key: 'phone', label: 'Phone', type: 'tel', placeholder: '+234 800 000 0000', half: true, allowMultiple: true },
      { key: 'country', label: 'Country of residence', placeholder: 'e.g. Nigeria', half: true },
      { key: 'city', label: 'City or state', placeholder: 'e.g. Lagos', half: true },
      { key: 'nationality', label: 'Nationality', placeholder: 'e.g. Nigerian', half: true },
      { key: 'languages', label: 'Languages spoken', placeholder: 'e.g. English, French', half: true },
    ],
  },
  {
    id: 'academics',
    title: 'Academics',
    description: 'Helps Vigil match degree levels, GPA cutoffs, and graduation windows.',
    fields: [
      { key: 'school', label: 'University or school', placeholder: 'e.g. University of Lagos', allowMultiple: true },
      { key: 'course', label: 'Course and current year', placeholder: 'e.g. Computer Engineering, 300 Level', half: true, allowMultiple: true },
      { key: 'gradYear', label: 'Expected graduation year', placeholder: 'e.g. 2027', half: true },
      { key: 'gpa', label: 'GPA or class of degree', placeholder: 'e.g. 4.4 / 5.0 or First Class', half: true },
      { key: 'testScores', label: 'Test scores (optional)', placeholder: 'e.g. IELTS 7.5, GRE 320', half: true },
    ],
  },
  {
    id: 'links',
    title: 'Links & portfolio',
    description: 'Auto-filled into internship, hackathon, and scholarship portals.',
    fields: [
      { key: 'linkedin', label: 'LinkedIn URL', type: 'url', placeholder: 'https://linkedin.com/in/yourname', allowMultiple: true },
      { key: 'github', label: 'GitHub URL', type: 'url', placeholder: 'https://github.com/yourname', half: true, allowMultiple: true },
      { key: 'portfolio', label: 'Portfolio or website', type: 'url', placeholder: 'https://yourname.dev', half: true, allowMultiple: true },
    ],
  },
  {
    id: 'context',
    title: 'Background, skills & goals',
    description: 'Gives Vigil real context so recommendations and essay drafts sound like you.',
    fields: [
      { key: 'skills', label: 'Key skills', placeholder: 'e.g. Python, React, circuit design, data analysis', allowMultiple: true },
      { key: 'interests', label: 'Research or career interests', placeholder: 'e.g. renewable energy, AI safety, fintech', half: true },
      { key: 'availability', label: 'Availability / work status', placeholder: 'e.g. SIWES Jul–Dec 2027, remote OK', half: true },
      { key: 'financialNeed', label: 'Funding preference', placeholder: 'e.g. Fully funded, stipend, tuition waiver' },
      { key: 'experience', label: 'Projects, leadership & work experience', multiline: true, placeholder: 'Briefly list internships, club leadership, volunteering, or standout projects.' },
      { key: 'careerGoals', label: 'Post-graduation goals', multiline: true, placeholder: 'Where do you want this degree, grant, or role to take you in 2–5 years?' },
      { key: 'bio', label: 'About you', multiline: true, placeholder: 'Your story, strengths, or background in a few sentences.', allowMultiple: true },
    ],
  },
];

export const PROFILE_FIELDS: ProfileFieldDef[] = PROFILE_SECTIONS.flatMap((s) =>
  s.fields.filter((f) => f.key !== 'bio')
);

export const APPLICATION_DEADLINE_FILTERS: {
  key: 'all' | 'soon' | 'open' | 'rolling' | 'closed';
  label: string;
}[] = [
  { key: 'all', label: 'Any deadline' },
  { key: 'soon', label: 'Closing ≤ 14d' },
  { key: 'open', label: 'Open' },
  { key: 'rolling', label: 'Rolling / Check' },
  { key: 'closed', label: 'Closed' },
];

export const SCAN_MESSAGES = [
  'Reading your profile…',
  'Searching across the web…',
  'Checking eligibility & URLs…',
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
  variants: [],
  essays: [],
  referees: [],
  awards: [],
  sources: DEFAULT_SOURCES,
  cadence: 'every_6h',
  autoSearch: true,
  minMatch: 70,
  kinds: ['Scholarships', 'Internships', 'Hackathons'],
  domains: [],
  level: 'Undergraduate',
  dest: [],
  workMode: 'any',
  fundingPref: 'any',
  q: '',
  excludeKeywords: '',
  strictMatch: true,
  officialOnly: false,
  cap: 3,
  time: '08:00',
  notif: false,
  theme: 'auto',
  items: [],
  inbox: [],
  last: '',
  rem: '',
  autoRunWhenReady: true,
  autoApplyOnDiscover: false,
  autoApplyMode: 'fill_and_review',
  autoApplyMaxPerRun: 3,
  writingTone: 'natural',
  writingStyleNote: '',
  taste: {
    mutedProviders: [],
    mutedCategories: [],
    mutedKeywords: [],
    likedCategories: [],
    likedProviders: [],
    recentFeedback: [],
  },
};
