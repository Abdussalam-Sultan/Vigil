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

export interface DiscoveryScheduleConfig {
  enabled: boolean;
  cadence: 'daily' | 'weekdays' | 'weekly';
  time: string;
  kinds: string[];
  level: string;
  dest: string[];
  q: string;
  minMatch: number;
  profileSummary: {
    country?: string;
    school?: string;
    course?: string;
    gpa?: string;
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

export interface DiscoveredFormField {
  k: string;
  l: string;
  t: 'text' | 'textarea' | 'file' | 'select';
  required?: boolean;
  options?: string[];
  step?: number;
}

export type AutomationMode = 'fill_and_review' | 'preflight_check' | 'scan_fields';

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
  uploadedFiles?: string[];
  manualItems: string[];
  discoveredFields?: DiscoveredFormField[];
  missingRequiredFields?: DiscoveredFormField[];
  requiresLogin: boolean;
  hasCaptcha: boolean;
  portalOpen: boolean;
  summary: string;
  artifactRunUrl?: string;
  error?: string;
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
  notified?: boolean;
  payload: {
    profile: Record<string, string | undefined>;
    extra: Array<{ label: string; value: string }>;
    referees: Array<{ name: string; role: string; email: string; relation: string }>;
    awards: Array<{ title: string; issuer: string; year: string; note: string }>;
    statement: string;
    answers: Array<{ q: string; a: string }>;
    checklist: string[];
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

export interface PersistedDiscoveryStore {
  config: DiscoveryScheduleConfig;
  discovered: ServerOpportunity[];
  runs: DiscoveryRunLog[];
  automationJobs: AutomationJob[];
  documents: StoredDocumentRecord[];
}

const DEFAULT_STORE: PersistedDiscoveryStore = {
  config: {
    enabled: false,
    cadence: 'daily',
    time: '08:00',
    kinds: [
      'Scholarships',
      'Internships',
      'SIWES placements',
      'Fellowships',
      'Grants',
      'Competitions',
      'Graduate programmes',
      'Entry-level jobs',
      'Research opportunities',
    ],
    level: 'Undergraduate',
    dest: ['Nigeria', 'UK', 'Europe', 'USA/Canada', 'Anywhere'],
    q: '',
    minMatch: 65,
    profileSummary: {},
    customSources: [],
  },
  discovered: [],
  runs: [],
  automationJobs: [],
  documents: [],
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
