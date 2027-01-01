import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = process.env.DATA_DIR?.trim()
  ? path.resolve(process.env.DATA_DIR.trim())
  : path.resolve(__dirname, '..', 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'discovery-store.json');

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

export interface TasteFeedbackEntry {
  title: string;
  provider?: string;
  category?: string;
  action: 'skip' | 'mute' | 'like';
  reason?: string;
  at: string;
}

export interface TastePreferences {
  mutedProviders: string[];
  mutedCategories: string[];
  mutedKeywords: string[];
  likedCategories: string[];
  likedProviders: string[];
  recentFeedback: TasteFeedbackEntry[];
}

export interface DiscoveryScheduleConfig {
  enabled: boolean;
  cadence: 'hourly' | 'every_3h' | 'every_6h' | 'daily' | 'weekdays' | 'weekly';
  time: string;
  kinds: string[];
  domains?: string[];
  level: string;
  dest: string[];
  workMode?: 'any' | 'remote' | 'hybrid' | 'onsite';
  fundingPref?: 'any' | 'paid' | 'fully_funded' | 'stipend';
  q: string;
  excludeKeywords?: string;
  strictMatch?: boolean;
  officialOnly?: boolean;
  minMatch: number;
  autoApplyOnDiscover?: boolean;
  autoApplyMode?: 'fill_and_review' | 'submit_approved';
  autoApplyMaxPerRun?: number;
  taste?: TastePreferences;
  profileSummary: {
    name?: string;
    email?: string;
    phone?: string;
    country?: string;
    city?: string;
    address?: string;
    nationality?: string;
    dob?: string;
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
    experience?: string;
    careerGoals?: string;
    financialNeed?: string;
    availability?: string;
    bio?: string;
  };
  vaultSummary?: {
    extra?: Array<{ l: string; v: string }>;
    essays?: Array<{ title: string; body: string; isSample?: boolean }>;
    referees?: Array<{ name: string; role: string; email: string; relation: string }>;
    awards?: Array<{ title: string; issuer: string; year: string; note: string }>;
    writingTone?: 'natural' | 'warm' | 'concise' | 'confident' | 'academic';
    writingStyleNote?: string;
  };
  customSources: Array<{ id: string; name: string; url: string; enabled: boolean }>;
  lastRunAt?: string;
}

export interface ServerOpportunity {
  id: string;
  title: string;
  provider: string;
  category: string;
  amount: string;
  deadline: string;
  url: string;
  tier: 'strong' | 'good' | 'stretch';
  match: number;
  fit: string[];
  watch: string;
  minutes: number;
  req: DiscoveredFormField[];
  formScanStatus?: 'verified_html' | 'external_form' | 'js_challenge' | 'needs_browser_scan';
  formScanComplete?: boolean;
  formNotice?: string;
  applyLinks?: string[];
  isOfficialSource: boolean;
  sourceVerified: boolean;
  discoveredAt: string;
  createdAt: number;
}

export interface StoredDocumentRecord {
  id: string;
  key: string;
  label: string;
  filename: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export type FormFieldType =
  | 'text'
  | 'url'
  | 'email'
  | 'tel'
  | 'number'
  | 'date'
  | 'textarea'
  | 'file'
  | 'select';

export interface DiscoveredFormField {
  k: string;
  l: string;
  t: FormFieldType;
  required?: boolean;
  options?: string[];
  step?: number;
}

export type ServerNotificationLevel = 'info' | 'success' | 'action' | 'error';

export interface ServerNotification {
  id: string;
  title: string;
  body: string;
  level: ServerNotificationLevel;
  createdAt: string;
  read: boolean;
  opportunityId?: string;
  jobId?: string;
  dedupeKey?: string;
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
  discoveredFields?: DiscoveredFormField[];
  missingRequiredFields?: DiscoveredFormField[];
  formDetected?: boolean;
  formScanComplete?: boolean;
  requiresLogin: boolean;
  hasCaptcha: boolean;
  portalOpen: boolean;
  submitted?: boolean;
  confirmationText?: string;
  summary: string;
  artifactRunUrl?: string;
  error?: string;
  attempts?: number;
  submitStrategy?: string;
  fallbackUsed?: string;
  validationErrors?: string[];
  skippedFields?: string[];
  debugNotes?: string[];
}

export interface AutomationJobProgressLogEntry {
  at: string;
  message: string;
}

export interface AutomationConsoleEntry {
  at: string;
  level: 'log' | 'info' | 'warn' | 'error';
  text: string;
}

export interface AutomationStepArtifact {
  id: string;
  step: string;
  title: string;
  at: string;
  screenshotId?: string;
  mimeType?: string;
  url?: string;
  note?: string;
}

export interface AutomationJobProgress {
  stage: string;
  stepIndex: number;
  totalSteps: number;
  detail: string;
  updatedAt: string;
  log: AutomationJobProgressLogEntry[];
}

export interface AutomationJob {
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
  notified?: boolean;
  progress?: AutomationJobProgress;
  stepArtifacts?: AutomationStepArtifact[];
  consoleLogs?: AutomationConsoleEntry[];
  payload: {
    profile: Record<string, string | undefined>;
    extra: Array<{ label: string; value: string }>;
    referees: Array<{ name: string; role: string; email: string; relation: string }>;
    awards: Array<{ title: string; issuer: string; year: string; note: string }>;
    statement: string;
    answers: Array<{ q: string; a: string }>;
    checklist: string[];
    applyLinks?: string[];
    documents: Array<{
      id?: string;
      key?: string;
      label: string;
      filename: string;
      mimeType?: string;
    }>;
  };
  report?: AutomationJobReport;
}

export interface WebPushSubscriptionRecord {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
  createdAt: string;
}

export interface WebPushStoreState {
  vapidPublicKey?: string;
  vapidPrivateKey?: string;
  subscriptions: WebPushSubscriptionRecord[];
}

export interface PersistedDiscoveryStore {
  config: DiscoveryScheduleConfig;
  discovered: ServerOpportunity[];
  runs: DiscoveryRunLog[];
  automationJobs: AutomationJob[];
  documents: StoredDocumentRecord[];
  notifications: ServerNotification[];
  webPush: WebPushStoreState;
}

const DEFAULT_STORE: PersistedDiscoveryStore = {
  config: {
    enabled: false,
    cadence: 'every_6h',
    time: '08:00',
    kinds: [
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
    ],
    domains: [],
    level: 'Undergraduate',
    dest: ['Nigeria', 'UK', 'Europe', 'USA/Canada', 'Anywhere'],
    workMode: 'any',
    fundingPref: 'any',
    q: '',
    excludeKeywords: '',
    strictMatch: true,
    officialOnly: false,
    minMatch: 65,
    autoApplyMode: 'fill_and_review',
    autoApplyMaxPerRun: 3,
    taste: {
      mutedProviders: [],
      mutedCategories: [],
      mutedKeywords: [],
      likedCategories: [],
      likedProviders: [],
      recentFeedback: [],
    },
    profileSummary: {},
    customSources: [],
  },
  discovered: [],
  runs: [],
  automationJobs: [],
  documents: [],
  notifications: [],
  webPush: {
    subscriptions: [],
  },
};

function assertConfined(target: string): void {
  const resolved = path.resolve(target);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Refusing filesystem access outside data directory.');
  }
}

export function readStore(): PersistedDiscoveryStore {
  try {
    assertConfined(STORE_PATH);
    if (!fs.existsSync(STORE_PATH)) {
      return structuredClone(DEFAULT_STORE);
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedDiscoveryStore>;
    const rawWebPush = parsed.webPush;
    return {
      config: { ...DEFAULT_STORE.config, ...(parsed.config || {}) },
      discovered: Array.isArray(parsed.discovered) ? parsed.discovered : [],
      runs: Array.isArray(parsed.runs) ? parsed.runs.slice(0, 30) : [],
      automationJobs: Array.isArray(parsed.automationJobs)
        ? parsed.automationJobs.slice(0, 100)
        : [],
      documents: Array.isArray(parsed.documents)
        ? parsed.documents.slice(0, 40)
        : [],
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications.slice(0, 80)
        : [],
      webPush: {
        vapidPublicKey:
          typeof rawWebPush?.vapidPublicKey === 'string'
            ? rawWebPush.vapidPublicKey
            : undefined,
        vapidPrivateKey:
          typeof rawWebPush?.vapidPrivateKey === 'string'
            ? rawWebPush.vapidPrivateKey
            : undefined,
        subscriptions: Array.isArray(rawWebPush?.subscriptions)
          ? rawWebPush.subscriptions.slice(0, 20)
          : [],
      },
    };
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

export function writeStore(store: PersistedDiscoveryStore): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    assertConfined(STORE_PATH);
    const tmpPath = path.resolve(DATA_DIR, `discovery-store.${process.pid}.tmp`);
    assertConfined(tmpPath);
    fs.writeFileSync(
      tmpPath,
      JSON.stringify(
        {
          config: store.config,
          discovered: store.discovered.slice(0, 250),
          runs: store.runs.slice(0, 30),
          automationJobs: store.automationJobs.slice(0, 100),
          documents: (store.documents || []).slice(0, 40),
          notifications: (store.notifications || []).slice(0, 80),
          webPush: {
            ...(store.webPush?.vapidPublicKey
              ? { vapidPublicKey: store.webPush.vapidPublicKey }
              : {}),
            ...(store.webPush?.vapidPrivateKey
              ? { vapidPrivateKey: store.webPush.vapidPrivateKey }
              : {}),
            subscriptions: (store.webPush?.subscriptions || []).slice(0, 20),
          },
        },
        null,
        2
      ),
      'utf-8'
    );
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('Failed to persist discovery store:', err);
  }
}
