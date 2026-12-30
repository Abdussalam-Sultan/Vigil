import fs from 'node:fs';
import path from 'node:path';
import {
  executeJobWithBrowser,
  getPlaywrightLaunchOptions,
  resolveChromiumExecutablePath,
  resolvePlaywright,
} from '../scripts/playwright-scheduled-runner.mjs';
import {
  claimDueJobs,
  dispatchGitHubWorkflow,
  getAutomationConfig,
  recordJobCallback,
  saveJobStepArtifact,
  type AutomationJobSummary,
} from './automation.ts';
import { getStoredDocumentFile } from './files.ts';
import { readStore } from './store.ts';

const PLAYWRIGHT_MODULE_CANDIDATES = [
  process.env.PLAYWRIGHT_MODULE_PATH,
  '/usr/local/share/bun-global/node_modules/playwright',
  '/usr/local/lib/node_modules/playwright',
  '/usr/lib/node_modules/playwright',
  path.resolve(process.cwd(), 'node_modules', 'playwright'),
].filter((p): p is string => Boolean(p));

const pendingJobIds: string[] = [];
const queuedSet = new Set<string>();
let draining = false;

export function isLocalPlaywrightAvailableSync(): boolean {
  const hasModule = PLAYWRIGHT_MODULE_CANDIDATES.some((p) => {
    try {
      return fs.existsSync(p);
    } catch {
      return false;
    }
  });
  if (!hasModule) return false;
  const exe = resolveChromiumExecutablePath();
  if (exe) return true;
  // Standard Playwright install may live inside default cache path
  const home = process.env.HOME || '/root';
  const defaultCache = path.join(home, '.cache', 'ms-playwright');
  return fs.existsSync(defaultCache);
}

interface LocalDocRef {
  id?: string;
  key?: string;
  label?: string;
  filename?: string;
  mimeType?: string;
}

function resolveLocalDocuments(jobDocs: LocalDocRef[], tempDir: string) {
  const resolved: Array<{
    id: string;
    key: string;
    label: string;
    filename: string;
    mimeType: string;
    localPath: string;
  }> = [];

  if (!Array.isArray(jobDocs) || jobDocs.length === 0) return resolved;
  fs.mkdirSync(tempDir, { recursive: true });
  const safeBase = path.resolve(tempDir);

  for (const doc of jobDocs) {
    if (!doc?.id) continue;
    const found = getStoredDocumentFile(String(doc.id));
    if (!found || !fs.existsSync(found.filePath)) continue;

    try {
      const rawName = path.basename(String(doc.filename || found.meta.filename || `${doc.id}.pdf`));
      const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 96) || `${doc.id}.pdf`;
      const dest = path.resolve(safeBase, `${doc.id}_${safeName}`);
      if (!dest.startsWith(safeBase + path.sep)) continue;
      fs.copyFileSync(found.filePath, dest);
      resolved.push({
        id: String(doc.id),
        key: String(doc.key || found.meta.key || ''),
        label: String(doc.label || found.meta.label || safeName),
        filename: safeName,
        mimeType: String(doc.mimeType || found.meta.mimeType || ''),
        localPath: dest,
      });
    } catch (err) {
      console.warn(
        `[Vigil LocalRunner] Could not stage document ${doc.id}:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  return resolved;
}

async function drainLocalQueue(): Promise<void> {
  if (draining) return;
  draining = true;

  let browser: { close: () => Promise<void> } | null = null;
  try {
    const playwright = await resolvePlaywright();
    if (!playwright?.chromium) {
      while (pendingJobIds.length > 0) {
        const jobId = pendingJobIds.shift()!;
        queuedSet.delete(jobId);
        recordJobCallback(jobId, {
          status: 'error',
          report: {
            filledCount: 0,
            filledFields: [],
            uploadedFiles: [],
            manualItems: [],
            requiresLogin: false,
            hasCaptcha: false,
            portalOpen: false,
            summary: 'Built-in browser is unavailable right now.',
            error: 'Playwright module could not be loaded on this server.',
          },
        });
      }
      return;
    }

    while (pendingJobIds.length > 0) {
      const jobId = pendingJobIds.shift()!;
      queuedSet.delete(jobId);

      // Skip jobs cancelled while waiting in the queue
      const current = readStore().automationJobs.find((j) => j.id === jobId);
      if (!current || current.status === 'cancelled' || current.status === 'completed') {
        continue;
      }

      const [claimed] = claimDueJobs(jobId);
      if (!claimed) continue;

      if (!browser) {
        const launchOpts = getPlaywrightLaunchOptions(true);
        console.log(
          `[Vigil LocalRunner] Launching headless Chromium (${launchOpts.executablePath || 'default binary'})...`
        );
        browser = await playwright.chromium.launch(launchOpts);
      }

      try {
        await executeJobWithBrowser(browser, claimed, {
          resolveDocuments: async (docs: LocalDocRef[], tempDocsDir: string) =>
            resolveLocalDocuments(docs, tempDocsDir),
          onProgress: async (stage: string, stepIndex: number, detail: string) => {
            recordJobCallback(jobId, {
              status: 'running',
              progress: { stage, stepIndex, totalSteps: 5, detail },
            });
          },
          onStepSnapshot: async (artifact: Record<string, unknown>) => {
            try {
              saveJobStepArtifact(jobId, artifact);
            } catch (err) {
              console.warn(
                `[Vigil LocalRunner] Step snapshot skipped for ${jobId}:`,
                err instanceof Error ? err.message : err
              );
            }
          },
          onComplete: async (
            status: string,
            report: Record<string, unknown>,
            consoleLogs: unknown[]
          ) => {
            recordJobCallback(jobId, {
              status,
              report,
              ...(Array.isArray(consoleLogs) && consoleLogs.length > 0 ? { consoleLogs } : {}),
            });
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[Vigil LocalRunner] Error executing ${jobId}:`, msg);
        recordJobCallback(jobId, {
          status: 'error',
          report: {
            filledCount: 0,
            filledFields: [],
            uploadedFiles: [],
            manualItems: [],
            requiresLogin: false,
            hasCaptcha: false,
            portalOpen: false,
            summary: 'The built-in browser hit an unexpected error while running this application.',
            error: msg.slice(0, 260),
          },
        });
      }
    }
  } finally {
    if (browser) {
      await browser.close().catch(() => null);
    }
    draining = false;
    // Handle any job queued right as the browser was shutting down
    if (pendingJobIds.length > 0) {
      void drainLocalQueue();
    }
  }
}

export function enqueueLocalAutomationJob(jobId: string): {
  queued: boolean;
  job?: AutomationJobSummary;
} {
  const existing = readStore().automationJobs.find((j) => j.id === jobId);
  if (!existing) {
    throw new Error('Scheduled job not found.');
  }

  if (!queuedSet.has(jobId)) {
    queuedSet.add(jobId);
    pendingJobIds.push(jobId);
  }

  // Mark running right away so the UI transitions immediately to live progress
  const updated = recordJobCallback(jobId, {
    status: 'running',
    progress: {
      stage: 'queued',
      stepIndex: 1,
      totalSteps: 5,
      detail: 'Starting the built-in browser to open the application portal…',
    },
  });

  // Run asynchronously in the background without blocking HTTP responses
  setImmediate(() => {
    void drainLocalQueue();
  });

  return {
    queued: true,
    job: updated || undefined,
  };
}

export async function dispatchAutomationJob(jobId: string): Promise<{
  dispatched: boolean;
  runner?: 'github_actions' | 'built_in';
  reason?: string;
  job?: AutomationJobSummary;
}> {
  const cfg = getAutomationConfig();
  const localAvailable = isLocalPlaywrightAvailableSync();
  const preferGitHub = process.env.VIGIL_PREFER_GITHUB_RUNNER === 'true';

  if (cfg.githubDispatchConfigured && (preferGitHub || !localAvailable)) {
    try {
      const res = await dispatchGitHubWorkflow(jobId);
      return { ...res, runner: 'github_actions' };
    } catch (err) {
      if (!localAvailable) throw err;
      console.warn(
        `[Vigil LocalRunner] GitHub dispatch failed for ${jobId}; running on built-in browser instead:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  if (localAvailable) {
    const res = enqueueLocalAutomationJob(jobId);
    return {
      dispatched: res.queued,
      runner: 'built_in',
      job: res.job,
    };
  }

  const res = await dispatchGitHubWorkflow(jobId);
  return res;
}
