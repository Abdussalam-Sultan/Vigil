export type OpportunityStatus = 'new' | 'need' | 'busy' | 'ready' | 'done' | 'skip';

export type OpportunityTier = 'strong' | 'good' | 'stretch';

export type RequirementFieldType =
  | 'text'
  | 'url'
  | 'email'
  | 'tel'
  | 'number'
  | 'date'
  | 'textarea'
  | 'file'
  | 'select';

export type ThemeMode = 'auto' | 'light' | 'dark';

export type TabKey = 'today' | 'search' | 'pipe' | 'inbox' | 'me';

/** Onboarding step: -1 = initial searching hero, 0/1/2 = setup steps */
export type OnboardingStep = -1 | 0 | 1 | 2;

export interface UserProfile {
  name?: string;
  email?: string;
  phone?: string;
  country?: string;
  city?: string;
  nationality?: string;
  languages?: string;
  school?: string;
  course?: string;
  gpa?: string;
  gradYear?: string;
  testScores?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  skills?: string;
  interests?: string;
  careerGoals?: string;
  experience?: string;
  financialNeed?: string;
  availability?: string;
  bio?: string;
  [key: string]: string | undefined;
}

export interface DocumentRecord {
  id: string;
  k: string;
  l: string;
  n: string;
  serverId?: string;
  mimeType?: string;
  sizeBytes?: number;
}

export interface ExtraDetail {
  id: string;
  k: string;
  l: string;
  v: string;
}

export interface EssaySnippet {
  id: string;
  title: string;
  body: string;
}

export interface RefereeRecord {
  id: string;
  name: string;
  role: string;
  email: string;
  relation: string;
}

export interface AwardRecord {
  id: string;
  title: string;
  issuer: string;
  year: string;
  note: string;
}

export interface DiscoverySource {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
}

export interface ProfileVariant {
  id: string;
  key: string;
  label: string;
  value: string;
}

export type SearchCadence =
  | 'hourly'
  | 'every_3h'
  | 'every_6h'
  | 'daily'
  | 'weekdays'
  | 'weekly';

export type ApplicationSort = 'deadline' | 'match' | 'recent';

export interface RequirementField {
  k: string;
  l: string;
  t: RequirementFieldType;
  required?: boolean;
  options?: string[];
  step?: number;
}

export interface ApplicationAnswer {
  q: string;
  a: string;
}

export interface ApplicationPack {
  statement: string;
  answers: ApplicationAnswer[];
  checklist: string[];
  fieldAnswers?: Record<string, string>;
}

export interface Opportunity {
  id: string;
  st: OpportunityStatus;
  title: string;
  provider: string;
  category?: string;
  amount: string;
  deadline: string;
  url: string;
  tier: OpportunityTier;
  match: number;
  fit: string[];
  watch: string;
  minutes: number;
  req: RequirementField[];
  ans: Record<string, string>;
  docChoices?: Record<string, string>;
  pack?: ApplicationPack;
  dd?: string;
  stp?: number;
  createdAt?: number;
  isCustom?: boolean;
  isOfficialSource?: boolean;
  sourceVerified?: boolean;
  discoveredAt?: string;
  formScanStatus?: 'verified_html' | 'external_form' | 'js_challenge' | 'needs_browser_scan';
  formNotice?: string;
  applyLinks?: string[];
}

export interface DiscoveryRunLog {
  id: string;
  startedAt: string;
  finishedAt: string;
  trigger: 'manual' | 'scheduled' | 'onboarding';
  status: 'ok' | 'error';
  foundCount: number;
  newCount: number;
  duplicatesRemoved: number;
  officialCount: number;
  categoriesSearched: string[];
  error?: string;
}

export interface DiscoveryStatusResponse {
  configured: boolean;
  scanInProgress: boolean;
  discoveredCount: number;
  runs: DiscoveryRunLog[];
  recentDiscovered?: Array<Omit<Opportunity, 'st' | 'ans'>>;
  config: {
    enabled: boolean;
    cadence: SearchCadence;
    time: string;
    lastRunAt?: string;
  };
}

export interface InboxNotification {
  id?: string;
  serverId?: string;
  level?: 'info' | 'success' | 'action' | 'error';
  t: string;
  b: string;
  at: string;
  r: 0 | 1;
}

export interface ServerNotificationRecord {
  id: string;
  title: string;
  body: string;
  level: 'info' | 'success' | 'action' | 'error';
  createdAt: string;
  read: boolean;
  opportunityId?: string;
  jobId?: string;
}

export interface NotificationDeliveryStatus {
  inApp: true;
  webPushConfigured?: boolean;
  webPushSubscriptions?: number;
  emailConfigured: boolean;
  emailProvider?: 'brevo' | null;
}

export interface NotificationsResponse {
  notifications: ServerNotificationRecord[];
  delivery: NotificationDeliveryStatus;
}

export interface VigilState {
  ob: OnboardingStep;
  done: boolean;
  p: UserProfile;
  docs: DocumentRecord[];
  extra: ExtraDetail[];
  variants?: ProfileVariant[];
  essays: EssaySnippet[];
  referees: RefereeRecord[];
  awards: AwardRecord[];
  sources: DiscoverySource[];
  cadence: SearchCadence;
  autoSearch?: boolean;
  minMatch: number;
  kinds: string[];
  level: string;
  dest: string[];
  q: string;
  cap: number;
  time: string;
  notif: boolean;
  theme: ThemeMode;
  items: Opportunity[];
  inbox: InboxNotification[];
  last: string;
  rem: string;
  retryAt?: number;
  autoRunWhenReady?: boolean;
  autoApplyOnDiscover?: boolean;
  autoApplyMode?: 'fill_and_review' | 'submit_approved';
}

export type AutomationMode =
  | 'fill_and_review'
  | 'submit_approved'
  | 'preflight_check'
  | 'scan_fields';

export type AutomationJobStatus =
  | 'scheduled'
  | 'running'
  | 'ready_for_review'
  | 'action_needed'
  | 'completed'
  | 'cancelled'
  | 'error';

export interface AutomationJobReport {
  checkedAt: string;
  finalUrl?: string;
  pageTitle?: string;
  followedApplyLink?: boolean;
  stepsVisited?: number;
  filledCount: number;
  filledFields: string[];
  filledFieldDetails?: Array<{ label: string; value: string }>;
  uploadedFiles?: string[];
  manualItems: string[];
  discoveredFields?: RequirementField[];
  missingRequiredFields?: RequirementField[];
  formDetected?: boolean;
  requiresLogin: boolean;
  hasCaptcha: boolean;
  portalOpen: boolean;
  submitted?: boolean;
  confirmationText?: string;
  summary: string;
  artifactRunUrl?: string;
  error?: string;
}

export interface AutomationJobProgressLogEntry {
  at: string;
  message: string;
}

export interface AutomationJobProgress {
  stage: string;
  stepIndex: number;
  totalSteps: number;
  detail: string;
  updatedAt: string;
  log: AutomationJobProgressLogEntry[];
}

export interface AutomationJobSummary {
  id: string;
  opportunityId: string;
  title: string;
  provider: string;
  url: string;
  deadline: string;
  mode: AutomationMode;
  scheduledFor: string;
  status: AutomationJobStatus;
  createdAt: string;
  updatedAt: string;
  dispatchedAt?: string;
  actionsUrl?: string;
  progress?: AutomationJobProgress;
  report?: AutomationJobReport;
}

export interface AutomationStatusResponse {
  githubDispatchConfigured: boolean;
  automationSecretConfigured: boolean;
  workflowFile: string;
  repoConfigured: boolean;
  jobs: AutomationJobSummary[];
}

export interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}
