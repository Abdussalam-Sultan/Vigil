import { autoQueueDiscoveredOpportunities } from './autoApply.ts';
import {
  getAutomationConfig,
  recoverStaleRunningJobs,
} from './automation.ts';
import {
  dispatchAutomationJob,
  isLocalPlaywrightAvailableSync,
} from './localRunner.ts';
import { isScanRunning, runDiscoveryScan } from './discovery.ts';
import { createServerNotification } from './notifications.ts';
import { readStore } from './store.ts';

const CHECK_INTERVAL_MS = 60 * 1000; // check every minute so scheduled runs start promptly
let schedulerHandle: NodeJS.Timeout | null = null;
let ticking = false;

export function isCadenceDue(
  cadence: 'hourly' | 'every_3h' | 'every_6h' | 'daily' | 'weekdays' | 'weekly',
  scheduledTime: string,
  lastRunAt?: string
): boolean {
  const now = new Date();
  const day = now.getDay(); // 0=Sun..6=Sat

  // Continuous interval cadences run around the clock using elapsed cooldowns
  if (cadence === 'hourly' || cadence === 'every_3h' || cadence === 'every_6h') {
    if (!lastRunAt) return true;
    const last = new Date(lastRunAt);
    if (Number.isNaN(last.getTime())) return true;
    const elapsedMs = now.getTime() - last.getTime();
    const intervalHours = cadence === 'hourly' ? 1 : cadence === 'every_3h' ? 3 : 6;
    // Slight 2-minute buffer so minute-based ticking hits the exact interval cleanly
    return elapsedMs >= intervalHours * 60 * 60 * 1000 - 2 * 60 * 1000;
  }

  if (cadence === 'weekdays' && (day === 0 || day === 6)) {
    return false;
  }

  const [hStr, mStr] = (scheduledTime || '08:00').split(':');
  const targetMinutes = Number(hStr) * 60 + Number(mStr);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  if (currentMinutes < targetMinutes) {
    return false;
  }

  if (!lastRunAt) return true;

  const last = new Date(lastRunAt);
  if (Number.isNaN(last.getTime())) return true;

  const elapsedMs = now.getTime() - last.getTime();

  if (cadence === 'weekly') {
    return elapsedMs >= 6.5 * 24 * 60 * 60 * 1000;
  }

  // Daily / weekdays: ensure we haven't already run today (and enforce 12h cooldown)
  const sameDay =
    last.getUTCFullYear() === now.getUTCFullYear() &&
    last.getUTCMonth() === now.getUTCMonth() &&
    last.getUTCDate() === now.getUTCDate();

  return !sameDay && elapsedMs >= 12 * 60 * 60 * 1000;
}

async function runSchedulerTick(): Promise<void> {
  if (ticking) return;
  ticking = true;
  try {
    recoverStaleRunningJobs();
    const store = readStore();

    // 1. Dispatch any due scheduled Playwright jobs automatically (works even when the app is closed)
    const autoCfg = getAutomationConfig();
    const canRunJobs =
      autoCfg.githubDispatchConfigured || isLocalPlaywrightAvailableSync();
    if (canRunJobs) {
      const nowMs = Date.now();
      const dueJobs = (store.automationJobs || []).filter(
        (j) => j.status === 'scheduled' && new Date(j.scheduledFor).getTime() <= nowMs
      );
      for (const job of dueJobs.slice(0, 2)) {
        try {
          console.log(`[Vigil Scheduler] Dispatching due Playwright run: ${job.id} (${job.title})`);
          await dispatchAutomationJob(job.id);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.error(`[Vigil Scheduler] Failed to dispatch ${job.id}:`, msg);
          createServerNotification({
            title: 'Scheduled run could not start',
            body: `${job.title}: ${msg}`,
            level: 'error',
            opportunityId: job.opportunityId,
            jobId: job.id,
            dedupeKey: `dispatch_err:${job.id}:${new Date().toISOString().slice(0, 13)}`,
          });
        }
      }
    }

    // 2. Run due background opportunity discovery scan
    if (!process.env.GEMINI_API_KEY?.trim()) return;
    if (isScanRunning()) return;
    if (!store.config.enabled) return;

    if (!isCadenceDue(store.config.cadence, store.config.time, store.config.lastRunAt)) {
      return;
    }

    console.log(`[Vigil Scheduler] Running automatic ${store.config.cadence} discovery scan...`);
    try {
      const { items, run } = await runDiscoveryScan({
        kinds: store.config.kinds,
        domains: store.config.domains || [],
        level: store.config.level,
        dest: store.config.dest,
        workMode: store.config.workMode || 'any',
        fundingPref: store.config.fundingPref || 'any',
        q: store.config.q,
        excludeKeywords: store.config.excludeKeywords || '',
        strictMatch: store.config.strictMatch !== false,
        officialOnly: Boolean(store.config.officialOnly),
        minMatch: store.config.minMatch,
        taste: store.config.taste,
        profile: store.config.profileSummary,
        sources: store.config.customSources,
        existingUrls: store.discovered.map((i) => i.url),
        existingTitles: store.discovered.map((i) => i.title),
        trigger: 'scheduled',
      });

      if (items.length > 0) {
        const extraCount = items.length - 1;
        createServerNotification({
          title: `${items.length} new match${items.length === 1 ? '' : 'es'} found`,
          body: `Top pick: ${items[0].title}${items[0].provider ? ` — ${items[0].provider}` : ''}${extraCount > 0 ? ` (+${extraCount} more)` : ''}`,
          level: 'success',
          opportunityId: items[0].id,
          dedupeKey: `scan:${run.id}`,
        });

        const latestCfg = readStore().config;
        if (latestCfg.autoApplyOnDiscover) {
          await autoQueueDiscoveredOpportunities(
            items,
            latestCfg,
            latestCfg.autoApplyMaxPerRun
          );
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[Vigil Scheduler] Scheduled scan error:', msg);
      createServerNotification({
        title: 'Automatic search hit an error',
        body: msg,
        level: 'error',
        dedupeKey: `scan_err:${new Date().toISOString().slice(0, 10)}`,
      });
    }
  } finally {
    ticking = false;
  }
}

export function startDiscoveryScheduler(): void {
  if (schedulerHandle) return;

  // Run an initial check shortly after server boot so restarts catch up on due jobs
  const startupTimer = setTimeout(() => {
    void runSchedulerTick();
  }, 15_000);
  if (typeof startupTimer.unref === 'function') {
    startupTimer.unref();
  }

  schedulerHandle = setInterval(() => {
    void runSchedulerTick();
  }, CHECK_INTERVAL_MS);

  if (typeof schedulerHandle.unref === 'function') {
    schedulerHandle.unref();
  }
}
