import { isScanRunning, runDiscoveryScan } from './discovery.ts';
import { readStore } from './store.ts';

const CHECK_INTERVAL_MS = 5 * 60 * 1000; // check every 5 minutes
let schedulerHandle: NodeJS.Timeout | null = null;

function isCadenceDue(
  cadence: 'daily' | 'weekdays' | 'weekly',
  scheduledTime: string,
  lastRunAt?: string
): boolean {
  const now = new Date();
  const day = now.getDay(); // 0=Sun..6=Sat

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

export function startDiscoveryScheduler(): void {
  if (schedulerHandle) return;

  schedulerHandle = setInterval(async () => {
    try {
      if (!process.env.GEMINI_API_KEY?.trim()) return;
      if (isScanRunning()) return;

      const store = readStore();
      if (!store.config.enabled) return;

      if (!isCadenceDue(store.config.cadence, store.config.time, store.config.lastRunAt)) {
        return;
      }

      console.log(`[Vigil Scheduler] Running automatic ${store.config.cadence} discovery scan...`);
      await runDiscoveryScan({
        kinds: store.config.kinds,
        level: store.config.level,
        dest: store.config.dest,
        q: store.config.q,
        minMatch: store.config.minMatch,
        profile: store.config.profileSummary,
        sources: store.config.customSources,
        existingUrls: store.discovered.map((i) => i.url),
        existingTitles: store.discovered.map((i) => i.title),
        trigger: 'scheduled',
      });
    } catch (err) {
      console.error('[Vigil Scheduler] Scheduled scan error:', err instanceof Error ? err.message : err);
    }
  }, CHECK_INTERVAL_MS);

  // Do not prevent clean process exit
  if (typeof schedulerHandle.unref === 'function') {
    schedulerHandle.unref();
  }
}
