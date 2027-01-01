import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSafePublicUrl } from './fetcher.ts';
import { createServerNotification } from './notifications.ts';
import {
  readStore,
  writeStore,
  type AutomationConsoleEntry,
  type AutomationJob,
  type AutomationJobProgress,
  type AutomationJobReport,
  type AutomationJobStatus,
  type AutomationMode,
  type AutomationStepArtifact,
  type FormFieldType,
} from './store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = process.env.DATA_DIR?.trim()
  ? path.resolve(process.env.DATA_DIR.trim())
  : path.resolve(__dirname, '..', 'data');
const SHOTS_DIR = path.resolve(DATA_DIR, 'automation-shots');
const SAFE_SHOT_ID_RE = /^shot_[a-f0-9]{12}$/;
const MAX_STEP_ARTIFACTS = 8;
const MAX_CONSOLE_LOGS = 60;
const MAX_SHOT_BYTES = 3 * 1024 * 1024;

const ALLOWED_MODES = new Set<AutomationMode>([
  'fill_and_review',
  'submit_approved',
  'preflight_check',
  'scan_fields',
]);
const ALLOWED_CALLBACK_STATUSES = new Set<AutomationJobStatus>([
  'running',
  'ready_for_review',
  'action_needed',
  'completed',
  'error',
]);
const SAFE_JOB_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;
const SAFE_REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const SAFE_WORKFLOW_RE = /^[A-Za-z0-9_.-]+\.ya?ml$/;
const STALE_RUNNING_MS = 8 * 60 * 1000; // 8 minutes with no heartbeat or report
const MAX_PROGRESS_LOG = 24;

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
  stepArtifacts?: AutomationStepArtifact[];
  consoleLogs?: AutomationConsoleEntry[];
}

export function getAutomationConfig() {
  const secret = process.env.VIGIL_AUTOMATION_SECRET?.trim() || '';
  const githubToken = process.env.GITHUB_TOKEN?.trim() || '';
  const rawRepo = process.env.GITHUB_REPO?.trim() || '';
  const rawWorkflow = process.env.GITHUB_WORKFLOW_FILE?.trim() || 'vigil-apply-scheduler.yml';

  const repoValid = SAFE_REPO_RE.test(rawRepo);
  const workflowValid = SAFE_WORKFLOW_RE.test(rawWorkflow);

  return {
    automationSecretConfigured: Boolean(secret),
    repoConfigured: repoValid,
    githubDispatchConfigured: Boolean(githubToken && repoValid && workflowValid),
    workflowFile: workflowValid ? rawWorkflow : 'vigil-apply-scheduler.yml',
  };
}

export function verifyAutomationBearer(authHeader: string | undefined): {
  ok: boolean;
  status: number;
  message: string;
} {
  const expected = process.env.VIGIL_AUTOMATION_SECRET?.trim();
  if (!expected) {
    return {
      ok: false,
      status: 503,
      message: 'VIGIL_AUTOMATION_SECRET is not configured on the server yet.',
    };
  }
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, message: 'Missing Bearer token.' };
  }
  const provided = authHeader.slice('Bearer '.length).trim();
  const expectedBuf = Buffer.from(expected, 'utf-8');
  const providedBuf = Buffer.from(provided, 'utf-8');
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return { ok: false, status: 401, message: 'Invalid automation token.' };
  }
  return { ok: true, status: 200, message: 'ok' };
}

function appendProgress(
  existing: AutomationJobProgress | undefined,
  stage: string,
  stepIndex: number,
  totalSteps: number,
  detail: string
): AutomationJobProgress {
  const now = new Date().toISOString();
  const prevLog = Array.isArray(existing?.log) ? existing!.log : [];
  const lastMsg = prevLog.length > 0 ? prevLog[prevLog.length - 1].message : '';
  const nextLog =
    detail && detail !== lastMsg
      ? [...prevLog, { at: now, message: detail }].slice(-MAX_PROGRESS_LOG)
      : prevLog;
  return {
    stage,
    stepIndex: Math.max(0, Math.min(totalSteps, Math.round(stepIndex))),
    totalSteps: Math.max(1, Math.min(10, Math.round(totalSteps))),
    detail,
    updatedAt: now,
    log: nextLog,
  };
}

export function toJobSummary(job: AutomationJob): AutomationJobSummary {
  return {
    id: job.id,
    opportunityId: job.opportunityId,
    title: job.title,
    provider: job.provider,
    url: job.url,
    deadline: job.deadline,
    mode: job.mode,
    scheduledFor: job.scheduledFor,
    status: job.status,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    dispatchedAt: job.dispatchedAt,
    actionsUrl: job.actionsUrl,
    progress: job.progress,
    report: job.report,
    stepArtifacts: job.stepArtifacts,
    consoleLogs: job.consoleLogs,
  };
}

function ensureShotsDir(): void {
  if (!fs.existsSync(SHOTS_DIR)) {
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
  }
}

function assertConfinedShotPath(target: string): void {
  const resolved = path.resolve(target);
  if (!resolved.startsWith(SHOTS_DIR + path.sep)) {
    throw new Error('Refusing access outside screenshot storage.');
  }
}

function detectImageExt(buffer: Buffer, requestedMime: string): { ext: string; mimeType: string } | null {
  if (buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { ext: '.png', mimeType: 'image/png' };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mimeType: 'image/jpeg' };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mimeType: 'image/webp' };
  }
  const cleanMime = requestedMime.toLowerCase().split(';')[0].trim();
  if (cleanMime === 'image/jpeg' || cleanMime === 'image/jpg') {
    return null;
  }
  return null;
}

function sanitizeConsoleText(raw: unknown): string {
  return String(raw ?? '')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/(pass(word|code)?|token|secret)\s*[:=]\s*\S+/gi, '$1=[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}

function sanitizeConsoleLogs(raw: unknown): AutomationConsoleEntry[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const allowedLevels = new Set<AutomationConsoleEntry['level']>(['log', 'info', 'warn', 'error']);
  const out: AutomationConsoleEntry[] = [];
  for (const item of raw.slice(-MAX_CONSOLE_LOGS)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const text = sanitizeConsoleText(obj.text ?? obj.message);
    if (!text) continue;
    const rawLevel = cleanString(obj.level, 12).toLowerCase() as AutomationConsoleEntry['level'];
    const level: AutomationConsoleEntry['level'] = allowedLevels.has(rawLevel) ? rawLevel : 'log';
    const rawAt = cleanString(obj.at, 40);
    const at = rawAt && !Number.isNaN(new Date(rawAt).getTime()) ? rawAt : new Date().toISOString();
    out.push({ at, level, text });
  }
  return out.length > 0 ? out : undefined;
}

function deleteShotFileQuietly(jobId: string, shotId: string, mimeType?: string): void {
  const ext = mimeType === 'image/png' ? '.png' : mimeType === 'image/webp' ? '.webp' : '.jpg';
  const candidateExts = [ext, '.jpg', '.png', '.webp'];
  for (const e of candidateExts) {
    try {
      const target = path.resolve(SHOTS_DIR, `${jobId}_${shotId}${e}`);
      if (target.startsWith(SHOTS_DIR + path.sep) && fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    } catch {
      // Best-effort cleanup
    }
  }
}

export function saveJobStepArtifact(
  jobId: string,
  body: Record<string, unknown>
): AutomationStepArtifact | null {
  if (!SAFE_JOB_ID_RE.test(jobId)) return null;
  const store = readStore();
  const idx = store.automationJobs.findIndex((j) => j.id === jobId);
  if (idx === -1) return null;

  const existing = store.automationJobs[idx];
  const step = cleanString(body.step, 32) || 'step';
  const title = cleanString(body.title, 80) || 'Step snapshot';
  const note = cleanString(body.note, 200) || undefined;
  const url = sanitizeOptionalHttpsUrl(body.url);
  const rawBase64 = cleanString(body.imageBase64, 5_000_000).replace(/^data:[^;]+;base64,/, '');
  const shotId = `shot_${crypto.randomBytes(6).toString('hex')}`;

  let savedShotId: string | undefined;
  let savedMime: string | undefined;

  if (rawBase64) {
    const buffer = Buffer.from(rawBase64, 'base64');
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_SHOT_BYTES) {
      throw new Error('Screenshot must be a non-empty image under 3 MB.');
    }
    const detected = detectImageExt(buffer, cleanString(body.mimeType, 40));
    if (!detected) {
      throw new Error('Screenshot must be a valid PNG, JPEG, or WEBP image.');
    }
    ensureShotsDir();
    const filePath = path.resolve(SHOTS_DIR, `${jobId}_${shotId}${detected.ext}`);
    const tmpPath = path.resolve(SHOTS_DIR, `${jobId}_${shotId}${detected.ext}.${process.pid}.tmp`);
    assertConfinedShotPath(filePath);
    assertConfinedShotPath(tmpPath);
    fs.writeFileSync(tmpPath, buffer);
    fs.renameSync(tmpPath, filePath);
    savedShotId = shotId;
    savedMime = detected.mimeType;
  }

  const artifact: AutomationStepArtifact = {
    id: shotId,
    step,
    title,
    at: new Date().toISOString(),
    ...(savedShotId ? { screenshotId: savedShotId, mimeType: savedMime } : {}),
    ...(url ? { url } : {}),
    ...(note ? { note } : {}),
  };

  const prevArtifacts = Array.isArray(existing.stepArtifacts) ? existing.stepArtifacts : [];
  const combined = [...prevArtifacts, artifact];
  while (combined.length > MAX_STEP_ARTIFACTS) {
    const dropped = combined.shift();
    if (dropped?.screenshotId) {
      deleteShotFileQuietly(jobId, dropped.screenshotId, dropped.mimeType);
    }
  }

  const incomingLogs = sanitizeConsoleLogs(body.consoleLogs);
  store.automationJobs[idx] = {
    ...existing,
    updatedAt: artifact.at,
    stepArtifacts: combined,
    ...(incomingLogs ? { consoleLogs: incomingLogs } : {}),
  };
  writeStore(store);
  return artifact;
}

export function getJobScreenshotFile(
  jobId: string,
  shotId: string
): { filePath: string; mimeType: string } | null {
  if (!SAFE_JOB_ID_RE.test(jobId) || !SAFE_SHOT_ID_RE.test(shotId)) return null;
  const exts: Array<{ ext: string; mimeType: string }> = [
    { ext: '.jpg', mimeType: 'image/jpeg' },
    { ext: '.png', mimeType: 'image/png' },
    { ext: '.webp', mimeType: 'image/webp' },
  ];
  for (const { ext, mimeType } of exts) {
    const filePath = path.resolve(SHOTS_DIR, `${jobId}_${shotId}${ext}`);
    if (filePath.startsWith(SHOTS_DIR + path.sep) && fs.existsSync(filePath)) {
      return { filePath, mimeType };
    }
  }
  return null;
}

function cleanString(value: unknown, maxLen: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

function sanitizeOptionalHttpsUrl(raw: unknown): string | undefined {
  const str = cleanString(raw, 500);
  if (!str) return undefined;
  try {
    const parsed = new URL(str);
    if (parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function recoverStaleRunningJobs(): number {
  const store = readStore();
  const nowMs = Date.now();
  let recovered = 0;

  for (let i = 0; i < store.automationJobs.length; i += 1) {
    const job = store.automationJobs[i];
    if (job.status !== 'running') continue;

    const lastActivityIso = job.progress?.updatedAt || job.dispatchedAt || job.updatedAt;
    const lastActivityMs = new Date(lastActivityIso).getTime();
    if (Number.isNaN(lastActivityMs) || nowMs - lastActivityMs < STALE_RUNNING_MS) {
      continue;
    }

    const isGitHubRun = Boolean(job.actionsUrl && /github\.com/i.test(job.actionsUrl));
    const timeoutNote = isGitHubRun
      ? 'GitHub Actions never called back after 8 minutes. Open Actions logs to check if the workflow failed, or confirm VIGIL_API_URL and VIGIL_AUTOMATION_SECRET match in GitHub Secrets.'
      : 'The browser run timed out after 8 minutes. Retry this application or open the portal link directly to finish.';
    const nowIso = new Date().toISOString();
    const updatedJob: AutomationJob = {
      ...job,
      status: 'error',
      updatedAt: nowIso,
      progress: appendProgress(
        job.progress,
        'timed_out',
        job.progress?.stepIndex || 1,
        job.progress?.totalSteps || 5,
        'Timed out waiting for a response from GitHub Actions.'
      ),
      report: {
        checkedAt: nowIso,
        filledCount: 0,
        filledFields: [],
        uploadedFiles: [],
        manualItems: [],
        requiresLogin: false,
        hasCaptcha: false,
        portalOpen: true,
        summary: timeoutNote,
        artifactRunUrl: job.actionsUrl,
        error: 'Timed out waiting for runner callback (8 min).',
      },
    };
    store.automationJobs[i] = updatedJob;
    recovered += 1;

    createServerNotification({
      title: 'Auto-fill timed out',
      body: `${updatedJob.title}: ${timeoutNote}`,
      level: 'error',
      opportunityId: updatedJob.opportunityId,
      jobId: updatedJob.id,
      dedupeKey: `timeout:${updatedJob.id}:${lastActivityIso}`,
    });
  }

  if (recovered > 0) {
    writeStore(store);
  }
  return recovered;
}

export function listAutomationJobs(): AutomationJobSummary[] {
  recoverStaleRunningJobs();
  const store = readStore();
  return [...store.automationJobs]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .map(toJobSummary);
}

export async function createScheduledJob(
  body: Record<string, unknown>
): Promise<AutomationJobSummary> {
  const rawUrl = cleanString(body.url, 600);
  const safeUrl = (await validateSafePublicUrl(rawUrl)).toString();

  const opportunityId = cleanString(body.opportunityId, 80);
  const title = cleanString(body.title, 200);
  if (!opportunityId || !title) {
    throw new Error('Opportunity ID and title are required.');
  }

  const rawScheduledFor = cleanString(body.scheduledFor, 64);
  const scheduledDate = new Date(rawScheduledFor);
  if (Number.isNaN(scheduledDate.getTime())) {
    throw new Error('Choose a valid date and time.');
  }

  const modeRaw = cleanString(body.mode, 32) as AutomationMode;
  const mode: AutomationMode = ALLOWED_MODES.has(modeRaw)
    ? modeRaw
    : 'fill_and_review';

  const rawPayload =
    body.payload && typeof body.payload === 'object'
      ? (body.payload as Record<string, unknown>)
      : {};

  const rawProfile =
    rawPayload.profile && typeof rawPayload.profile === 'object'
      ? (rawPayload.profile as Record<string, unknown>)
      : {};

  const profile: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(rawProfile).slice(0, 20)) {
    const key = cleanString(k, 40);
    // Explicitly strip any password-like field names from ever being persisted
    if (!key || /pass(word|code)?|secret|token|pin|ssn/i.test(key)) continue;
    profile[key] = cleanString(v, 1000);
  }

  const extra = Array.isArray(rawPayload.extra)
    ? rawPayload.extra
        .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
        .slice(0, 25)
        .map((x) => ({
          label: cleanString(x.label ?? x.l, 80),
          value: cleanString(x.value ?? x.v, 500),
        }))
        .filter((x) => x.label && x.value && !/pass(word|code)?|secret|token|pin/i.test(x.label))
    : [];

  const referees = Array.isArray(rawPayload.referees)
    ? rawPayload.referees
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .slice(0, 6)
        .map((r) => ({
          name: cleanString(r.name, 120),
          role: cleanString(r.role, 120),
          email: cleanString(r.email, 160),
          relation: cleanString(r.relation, 120),
        }))
        .filter((r) => r.name)
    : [];

  const awards = Array.isArray(rawPayload.awards)
    ? rawPayload.awards
        .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
        .slice(0, 12)
        .map((a) => ({
          title: cleanString(a.title, 160),
          issuer: cleanString(a.issuer, 120),
          year: cleanString(a.year, 16),
          note: cleanString(a.note, 300),
        }))
        .filter((a) => a.title)
    : [];

  const answers = Array.isArray(rawPayload.answers)
    ? rawPayload.answers
        .filter((qa): qa is Record<string, unknown> => Boolean(qa && typeof qa === 'object'))
        .slice(0, 20)
        .map((qa) => ({
          q: cleanString(qa.q, 400),
          a: cleanString(qa.a, 3000),
        }))
        .filter((qa) => qa.q && qa.a)
    : [];

  const checklist = Array.isArray(rawPayload.checklist)
    ? rawPayload.checklist.map((c) => cleanString(c, 200)).filter(Boolean).slice(0, 20)
    : [];

  const applyLinks = Array.isArray(rawPayload.applyLinks)
    ? rawPayload.applyLinks
        .map((link) => cleanString(link, 600))
        .filter((link) => /^https?:\/\//i.test(link))
        .slice(0, 6)
    : [];

  const documents = Array.isArray(rawPayload.documents)
    ? rawPayload.documents
        .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
        .slice(0, 20)
        .map((d) => ({
          id: cleanString(d.id ?? d.serverId, 40) || undefined,
          key: cleanString(d.key ?? d.k, 40) || undefined,
          label: cleanString(d.label ?? d.l, 100),
          filename: cleanString(d.filename ?? d.n, 160),
          mimeType: cleanString(d.mimeType, 100) || undefined,
        }))
        .filter((d) => d.filename)
    : [];

  const now = new Date().toISOString();
  const store = readStore();

  // Replace an existing active scheduled job for the same opportunity so users can easily reschedule
  const existingIdx = store.automationJobs.findIndex(
    (j) =>
      j.opportunityId === opportunityId &&
      (j.status === 'scheduled' || j.status === 'action_needed' || j.status === 'error')
  );

  const job: AutomationJob = {
    id:
      existingIdx >= 0
        ? store.automationJobs[existingIdx].id
        : `job_${crypto.randomBytes(6).toString('hex')}`,
    opportunityId,
    title,
    provider: cleanString(body.provider, 160),
    url: safeUrl,
    deadline: cleanString(body.deadline, 40),
    mode,
    scheduledFor: scheduledDate.toISOString(),
    status: 'scheduled',
    createdAt: existingIdx >= 0 ? store.automationJobs[existingIdx].createdAt : now,
    updatedAt: now,
    payload: {
      profile,
      extra,
      referees,
      awards,
      statement: cleanString(rawPayload.statement, 8000),
      answers,
      checklist,
      applyLinks,
      documents,
    },
  };

  if (existingIdx >= 0) {
    store.automationJobs[existingIdx] = job;
  } else {
    store.automationJobs.unshift(job);
  }
  writeStore(store);

  return toJobSummary(job);
}

export function cancelAutomationJob(jobId: string): AutomationJobSummary | null {
  if (!SAFE_JOB_ID_RE.test(jobId)) return null;
  const store = readStore();
  const idx = store.automationJobs.findIndex((j) => j.id === jobId);
  if (idx === -1) return null;
  const existing = store.automationJobs[idx];
  store.automationJobs[idx] = {
    ...existing,
    status: 'cancelled',
    updatedAt: new Date().toISOString(),
    progress: appendProgress(
      existing.progress,
      'cancelled',
      existing.progress?.stepIndex || 0,
      existing.progress?.totalSteps || 5,
      'Cancelled by you.'
    ),
  };
  writeStore(store);
  return toJobSummary(store.automationJobs[idx]);
}

export function completeAutomationJob(jobId: string): AutomationJobSummary | null {
  if (!SAFE_JOB_ID_RE.test(jobId)) return null;
  const store = readStore();
  const idx = store.automationJobs.findIndex((j) => j.id === jobId);
  if (idx === -1) return null;
  store.automationJobs[idx] = {
    ...store.automationJobs[idx],
    status: 'completed',
    updatedAt: new Date().toISOString(),
  };
  writeStore(store);
  return toJobSummary(store.automationJobs[idx]);
}

export function retryAutomationJob(
  jobId: string,
  modeOverride?: AutomationMode
): AutomationJobSummary | null {
  if (!SAFE_JOB_ID_RE.test(jobId)) return null;
  const store = readStore();
  const idx = store.automationJobs.findIndex((j) => j.id === jobId);
  if (idx === -1) return null;
  const existing = store.automationJobs[idx];
  const prevAttempts = existing.report?.attempts || 1;
  const nowIso = new Date().toISOString();
  const nextMode =
    modeOverride && ALLOWED_MODES.has(modeOverride) ? modeOverride : existing.mode;
  store.automationJobs[idx] = {
    ...existing,
    mode: nextMode,
    status: 'scheduled',
    scheduledFor: nowIso,
    updatedAt: nowIso,
    progress: appendProgress(
      existing.progress,
      'retry',
      1,
      5,
      `Queued retry (attempt ${prevAttempts + 1}) with fallback steps enabled…`
    ),
  };
  writeStore(store);
  return toJobSummary(store.automationJobs[idx]);
}

export function claimDueJobs(specificJobId?: string): AutomationJob[] {
  const store = readStore();
  const nowMs = Date.now();
  const claimed: AutomationJob[] = [];

  for (let i = 0; i < store.automationJobs.length; i += 1) {
    const job = store.automationJobs[i];
    if (specificJobId) {
      if (!SAFE_JOB_ID_RE.test(specificJobId)) continue;
      if (job.id !== specificJobId) continue;
      if (job.status === 'cancelled') continue;
    } else {
      if (job.status !== 'scheduled') continue;
      if (new Date(job.scheduledFor).getTime() > nowMs) continue;
    }

    const nowIso = new Date().toISOString();
    const updated: AutomationJob = {
      ...job,
      status: 'running',
      dispatchedAt: job.dispatchedAt || nowIso,
      updatedAt: nowIso,
      progress: appendProgress(
        job.progress,
        'starting',
        2,
        5,
        'Cloud browser picked up your application and is starting up.'
      ),
    };
    store.automationJobs[i] = updated;
    claimed.push(updated);
    if (claimed.length >= 5) break;
  }

  if (claimed.length > 0) {
    writeStore(store);
  }
  return claimed;
}

export function recordJobCallback(
  jobId: string,
  body: Record<string, unknown>
): AutomationJobSummary | null {
  if (!SAFE_JOB_ID_RE.test(jobId)) return null;
  const store = readStore();
  const idx = store.automationJobs.findIndex((j) => j.id === jobId);
  if (idx === -1) return null;

  const existing = store.automationJobs[idx];
  const rawStatus = cleanString(body.status, 32) as AutomationJobStatus;
  const nextStatus: AutomationJobStatus = ALLOWED_CALLBACK_STATUSES.has(rawStatus)
    ? rawStatus
    : 'ready_for_review';

  // Ignore late running heartbeats once a job is already completed or cancelled
  if (
    nextStatus === 'running' &&
    (existing.status === 'completed' || existing.status === 'cancelled')
  ) {
    return toJobSummary(existing);
  }

  // Handle live progress heartbeat callback without creating spammy notifications
  if (nextStatus === 'running') {
    const rawProgress =
      body.progress && typeof body.progress === 'object'
        ? (body.progress as Record<string, unknown>)
        : {};
    const stage = cleanString(rawProgress.stage, 40) || 'working';
    const stepIndex = Number(rawProgress.stepIndex) || existing.progress?.stepIndex || 2;
    const totalSteps = Number(rawProgress.totalSteps) || existing.progress?.totalSteps || 5;
    const detail = cleanString(rawProgress.detail, 220) || 'Working on your application…';
    const rawRunUrl = sanitizeOptionalHttpsUrl(rawProgress.runUrl);
    const incomingLogs = sanitizeConsoleLogs(body.consoleLogs ?? rawProgress.consoleLogs);
    const nowIso = new Date().toISOString();
    const updatedJob: AutomationJob = {
      ...existing,
      status: 'running',
      updatedAt: nowIso,
      actionsUrl: rawRunUrl || existing.actionsUrl,
      progress: appendProgress(existing.progress, stage, stepIndex, totalSteps, detail),
      ...(incomingLogs ? { consoleLogs: incomingLogs } : {}),
    };
    store.automationJobs[idx] = updatedJob;
    writeStore(store);
    return toJobSummary(updatedJob);
  }

  const rawReport =
    body.report && typeof body.report === 'object'
      ? (body.report as Record<string, unknown>)
      : {};

  const parseFieldList = (raw: unknown) => {
    if (!Array.isArray(raw)) return undefined;
    const allowedTypes = new Set<FormFieldType>([
      'text',
      'url',
      'email',
      'tel',
      'number',
      'date',
      'textarea',
      'file',
      'select',
    ]);
    const list = raw
      .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
      .slice(0, 40)
      .map((f) => {
        const rawT = cleanString(f.t ?? f.type, 16).toLowerCase() as FormFieldType;
        const t: FormFieldType = allowedTypes.has(rawT) ? rawT : 'text';
        const opts = Array.isArray(f.options)
          ? f.options.map((o) => cleanString(o, 80)).filter(Boolean).slice(0, 25)
          : undefined;
        return {
          k: cleanString(f.k ?? f.key, 40) || 'field',
          l: cleanString(f.l ?? f.label, 90),
          t,
          required: typeof f.required === 'boolean' ? f.required : true,
          ...(opts && opts.length > 0 ? { options: opts } : {}),
          ...(typeof f.step === 'number' ? { step: Math.max(1, Math.min(10, Math.round(f.step))) } : {}),
        };
      })
      .filter((f) => f.l);
    return list.length > 0 ? list : undefined;
  };

  const report: AutomationJobReport = {
    checkedAt: new Date().toISOString(),
    finalUrl: sanitizeOptionalHttpsUrl(rawReport.finalUrl),
    pageTitle: cleanString(rawReport.pageTitle, 200) || undefined,
    followedApplyLink: Boolean(rawReport.followedApplyLink),
    stepsVisited: Math.max(1, Math.min(10, Number(rawReport.stepsVisited) || 1)),
    filledCount: Math.max(0, Math.min(200, Number(rawReport.filledCount) || 0)),
    filledFields: Array.isArray(rawReport.filledFields)
      ? rawReport.filledFields.map((f) => cleanString(f, 160)).filter(Boolean).slice(0, 60)
      : [],
    filledFieldDetails: Array.isArray(rawReport.filledFieldDetails)
      ? rawReport.filledFieldDetails
          .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
          .map((d) => ({
            label: cleanString(d.label, 100),
            value: cleanString(d.value, 220),
          }))
          .filter((d) => d.label && d.value)
          .slice(0, 40)
      : undefined,
    uploadedFiles: Array.isArray(rawReport.uploadedFiles)
      ? rawReport.uploadedFiles.map((f) => cleanString(f, 160)).filter(Boolean).slice(0, 20)
      : [],
    manualItems: Array.isArray(rawReport.manualItems)
      ? rawReport.manualItems.map((m) => cleanString(m, 200)).filter(Boolean).slice(0, 40)
      : [],
    discoveredFields: parseFieldList(rawReport.discoveredFields),
    missingRequiredFields: parseFieldList(rawReport.missingRequiredFields),
    formDetected:
      typeof rawReport.formDetected === 'boolean' ? rawReport.formDetected : undefined,
    formScanComplete:
      typeof rawReport.formScanComplete === 'boolean'
        ? rawReport.formScanComplete
        : undefined,
    requiresLogin: Boolean(rawReport.requiresLogin),
    hasCaptcha: Boolean(rawReport.hasCaptcha),
    portalOpen: rawReport.portalOpen !== false,
    submitted: Boolean(rawReport.submitted),
    confirmationText: cleanString(rawReport.confirmationText, 300) || undefined,
    summary:
      cleanString(rawReport.summary, 400) ||
      (rawReport.submitted
        ? 'Application submitted in the cloud browser.'
        : nextStatus === 'ready_for_review'
          ? 'Fields filled and screenshot captured for review.'
          : 'Portal needs your attention.'),
    artifactRunUrl: sanitizeOptionalHttpsUrl(rawReport.artifactRunUrl),
    error: cleanString(rawReport.error, 300) || undefined,
    attempts:
      typeof rawReport.attempts === 'number' && Number.isFinite(rawReport.attempts)
        ? Math.max(1, Math.min(10, Math.round(rawReport.attempts)))
        : undefined,
    submitStrategy: cleanString(rawReport.submitStrategy, 80) || undefined,
    fallbackUsed: cleanString(rawReport.fallbackUsed, 120) || undefined,
    validationErrors: Array.isArray(rawReport.validationErrors)
      ? rawReport.validationErrors.map((v) => cleanString(v, 180)).filter(Boolean).slice(0, 12)
      : undefined,
    skippedFields: Array.isArray(rawReport.skippedFields)
      ? rawReport.skippedFields.map((s) => cleanString(s, 140)).filter(Boolean).slice(0, 25)
      : undefined,
    debugNotes: Array.isArray(rawReport.debugNotes)
      ? rawReport.debugNotes.map((n) => cleanString(n, 200)).filter(Boolean).slice(0, 20)
      : undefined,
  };

  const incomingConsoleLogs = sanitizeConsoleLogs(body.consoleLogs ?? rawReport.consoleLogs);
  const nowIso = new Date().toISOString();
  const updatedJob: AutomationJob = {
    ...existing,
    status: nextStatus,
    notified: true,
    updatedAt: nowIso,
    progress: appendProgress(
      existing.progress,
      nextStatus === 'error' ? 'error' : nextStatus === 'action_needed' ? 'action_needed' : 'review',
      5,
      5,
      report.summary
    ),
    report,
    ...(incomingConsoleLogs ? { consoleLogs: incomingConsoleLogs } : {}),
  };
  store.automationJobs[idx] = updatedJob;
  writeStore(store);

  const level =
    nextStatus === 'ready_for_review' || nextStatus === 'completed'
      ? 'success'
      : nextStatus === 'action_needed'
        ? 'action'
        : 'error';
  const heading =
    nextStatus === 'completed' && report.submitted
      ? 'Application submitted'
      : nextStatus === 'ready_for_review'
        ? 'Application ready to review'
        : nextStatus === 'action_needed'
          ? 'Help needed on application'
          : nextStatus === 'completed'
            ? 'Application marked done'
            : 'Automation run failed';

  createServerNotification({
    title: heading,
    body: `${updatedJob.title}: ${report.summary}`,
    level,
    opportunityId: updatedJob.opportunityId,
    jobId: updatedJob.id,
    dedupeKey: `job:${updatedJob.id}:${report.checkedAt}`,
  });

  return toJobSummary(updatedJob);
}

export async function dispatchGitHubWorkflow(jobId: string): Promise<{
  dispatched: boolean;
  reason?: string;
  job?: AutomationJobSummary;
}> {
  if (!SAFE_JOB_ID_RE.test(jobId)) {
    throw new Error('Invalid job ID.');
  }

  const store = readStore();
  const idx = store.automationJobs.findIndex((j) => j.id === jobId);
  if (idx === -1) {
    throw new Error('Scheduled job not found.');
  }

  const cfg = getAutomationConfig();
  if (!cfg.githubDispatchConfigured) {
    // Move scheduledFor to now so the next scheduled GitHub Actions cron picks it up automatically
    store.automationJobs[idx] = {
      ...store.automationJobs[idx],
      status: 'scheduled',
      scheduledFor: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    writeStore(store);
    return {
      dispatched: false,
      reason:
        'Queued for immediate pickup on the next GitHub Actions run. Set GITHUB_TOKEN and GITHUB_REPO on the server for instant one-tap dispatch.',
      job: toJobSummary(store.automationJobs[idx]),
    };
  }

  const token = process.env.GITHUB_TOKEN!.trim();
  const repo = process.env.GITHUB_REPO!.trim();
  const ref = process.env.GITHUB_REF?.trim() || 'main';
  const endpoint = `https://api.github.com/repos/${repo}/actions/workflows/${cfg.workflowFile}/dispatches`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      'User-Agent': 'vigil-scholarship-agent',
    },
    body: JSON.stringify({
      ref,
      inputs: { job_id: jobId },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`GitHub dispatch failed (HTTP ${response.status})${errText ? `: ${errText.slice(0, 140)}` : ''}`);
  }

  const nowIso = new Date().toISOString();
  const actionsUrl = `https://github.com/${repo}/actions/workflows/${encodeURIComponent(cfg.workflowFile)}`;
  const prevArtifacts = store.automationJobs[idx].stepArtifacts || [];
  for (const old of prevArtifacts) {
    if (old.screenshotId) {
      deleteShotFileQuietly(jobId, old.screenshotId, old.mimeType);
    }
  }
  store.automationJobs[idx] = {
    ...store.automationJobs[idx],
    status: 'running',
    dispatchedAt: nowIso,
    actionsUrl,
    updatedAt: nowIso,
    report: undefined,
    stepArtifacts: [],
    consoleLogs: [],
    progress: appendProgress(
      undefined,
      'queued',
      1,
      5,
      `Sent to GitHub Actions (${cfg.workflowFile}). Waiting for the browser to boot…`
    ),
  };
  writeStore(store);

  return {
    dispatched: true,
    job: toJobSummary(store.automationJobs[idx]),
  };
}
