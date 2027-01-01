import {
  createScheduledJob,
  getAutomationConfig,
} from './automation.ts';
import {
  dispatchAutomationJob,
  isLocalPlaywrightAvailableSync,
} from './localRunner.ts';
import { generateTailoredApplicationPack } from './discovery.ts';
import { listStoredDocuments } from './files.ts';
import { createServerNotification } from './notifications.ts';
import { evaluateCandidateRelevance } from './relevance.ts';
import { readStore, type DiscoveryScheduleConfig, type ServerOpportunity } from './store.ts';

const DEFAULT_MAX_AUTO_QUEUE_PER_SCAN = 3;

export interface AutoQueueResult {
  queued: number;
  dispatched: number;
  jobs: Array<{
    id: string;
    opportunityId: string;
    title: string;
    mode: 'fill_and_review' | 'submit_approved';
    status: string;
  }>;
  skippedReason?: string;
}

/**
 * Autonomously drafts answers and schedules Playwright fill/submit jobs for
 * newly discovered opportunities during background scans — even when the user
 * does not have Vigil open. Never bypasses logins or visible CAPTCHAs.
 */
export async function autoQueueDiscoveredOpportunities(
  items: ServerOpportunity[],
  config: DiscoveryScheduleConfig,
  maxItems?: number
): Promise<AutoQueueResult> {
  if (!config.autoApplyOnDiscover || items.length === 0) {
    return { queued: 0, dispatched: 0, jobs: [] };
  }

  const profile = config.profileSummary || {};
  if (!profile.name?.trim() || !profile.email?.trim()) {
    return {
      queued: 0,
      dispatched: 0,
      jobs: [],
      skippedReason: 'Add your name and email in Profile to enable background auto-apply.',
    };
  }

  const configuredLimit = Number(maxItems ?? config.autoApplyMaxPerRun ?? DEFAULT_MAX_AUTO_QUEUE_PER_SCAN);
  const limit = Math.max(1, Math.min(5, Math.floor(configuredLimit || DEFAULT_MAX_AUTO_QUEUE_PER_SCAN)));
  const minMatch = Math.max(0, Math.min(95, Number(config.minMatch) || 0));
  const mode = config.autoApplyMode === 'submit_approved' ? 'submit_approved' : 'fill_and_review';
  const storedDocs = listStoredDocuments();
  const autoCfg = getAutomationConfig();
  const vault = config.vaultSummary || {};
  const extraVault = Array.isArray(vault.extra) ? vault.extra : [];
  const essaysVault = Array.isArray(vault.essays) ? vault.essays : [];
  const refereesVault = Array.isArray(vault.referees) ? vault.referees : [];
  const awardsVault = Array.isArray(vault.awards) ? vault.awards : [];

  const existingJobs = readStore().automationJobs || [];
  const alreadyHandledIds = new Set(
    existingJobs
      .filter((j) => ['scheduled', 'running', 'ready_for_review', 'completed'].includes(j.status))
      .map((j) => j.opportunityId)
  );
  const alreadyHandledUrls = new Set(
    existingJobs
      .filter((j) => ['scheduled', 'running', 'ready_for_review', 'completed'].includes(j.status))
      .map((j) => (j.url || '').toLowerCase())
  );

  const relevanceCtx = {
    kinds: config.kinds || [],
    domains: config.domains || [],
    level: config.level || 'Undergraduate',
    dest: config.dest || [],
    workMode: config.workMode || 'any',
    fundingPref: config.fundingPref || 'any',
    q: config.q || '',
    excludeKeywords: config.excludeKeywords || '',
    strictMatch: config.strictMatch !== false,
    officialOnly: Boolean(config.officialOnly),
    taste: config.taste,
    profile,
  };

  const candidates = items
    .filter((item) => {
      if (!/^https?:\/\//i.test(item.url || '')) return false;
      if (alreadyHandledIds.has(item.id) || alreadyHandledUrls.has(item.url.toLowerCase())) {
        return false;
      }
      if (minMatch > 0 && (item.match || 0) < minMatch) return false;
      if (config.strictMatch !== false) {
        const verdict = evaluateCandidateRelevance(
          {
            title: item.title,
            provider: item.provider,
            url: item.url,
            summary: (item.fit || []).join(' '),
            amount: item.amount,
            categoryHint: item.category,
            isAggregator: !item.isOfficialSource,
          },
          relevanceCtx
        );
        if (!verdict.allowed) return false;
      }
      return true;
    })
    .sort((a, b) => (b.match || 0) - (a.match || 0))
    .slice(0, limit);

  if (candidates.length === 0) {
    return {
      queued: 0,
      dispatched: 0,
      jobs: [],
      skippedReason: `No new matches met your ${minMatch}% minimum fit and relevance rules.`,
    };
  }

  let queued = 0;
  let dispatched = 0;
  const jobs: AutoQueueResult['jobs'] = [];

  for (const item of candidates) {
    try {
      let statement = '';
      let answers: Array<{ q: string; a: string }> = [];
      let checklist: string[] = [];

      if (process.env.GEMINI_API_KEY?.trim()) {
        try {
          const pack = await generateTailoredApplicationPack({
            opportunity: {
              title: item.title,
              provider: item.provider,
              category: item.category,
              amount: item.amount,
              deadline: item.deadline,
              url: item.url,
              fit: item.fit,
              req: item.req || [],
            },
            profile: { ...profile },
            extra: extraVault,
            essays: essaysVault,
            referees: refereesVault,
            awards: awardsVault,
            docs: storedDocs.map((d) => ({
              k: d.key,
              l: d.label,
              n: d.filename,
            })),
            tone: vault.writingTone,
            styleNote: vault.writingStyleNote,
          });
          statement = pack.statement || '';
          answers = Array.isArray(pack.answers) ? pack.answers : [];
          checklist = Array.isArray(pack.checklist) ? pack.checklist : [];
        } catch (err) {
          console.warn(
            `[Vigil AutoApply] Drafting failed for ${item.title}; continuing with profile details:`,
            err instanceof Error ? err.message : err
          );
        }
      }

      const job = await createScheduledJob({
        opportunityId: item.id,
        title: item.title,
        url: item.url,
        scheduledFor: new Date().toISOString(),
        mode,
        payload: {
          profile: { ...profile },
          extra: extraVault.map((e) => ({ label: e.l, value: e.v })),
          referees: refereesVault,
          awards: awardsVault,
          statement,
          answers,
          checklist,
          applyLinks: (item.applyLinks || []).slice(0, 6),
          documents: storedDocs.map((d) => ({
            id: d.id,
            key: d.key,
            label: d.label,
            filename: d.filename,
            mimeType: d.mimeType,
          })),
        },
      });
      queued += 1;
      jobs.push({
        id: job.id,
        opportunityId: job.opportunityId,
        title: job.title,
        mode,
        status: job.status,
      });

      const localAvailable = isLocalPlaywrightAvailableSync();
      const canDispatchNow = autoCfg.githubDispatchConfigured || localAvailable;

      if (canDispatchNow) {
        try {
          await dispatchAutomationJob(job.id);
          dispatched += 1;
        } catch (err) {
          console.warn(
            `[Vigil AutoApply] Immediate dispatch failed for ${job.id} (will run on next cron):`,
            err instanceof Error ? err.message : err
          );
        }
      }

      createServerNotification({
        title: mode === 'submit_approved' ? 'Auto-submit started' : 'Auto-fill started',
        body: `${item.title}${item.provider ? ` — ${item.provider}` : ''}. ${
          autoCfg.githubDispatchConfigured
            ? 'Cloud runner started in the background.'
            : localAvailable
              ? 'Built-in browser started in the background.'
              : 'Will run on the next scheduled check.'
        }`,
        level: 'info',
        opportunityId: item.id,
        jobId: job.id,
        dedupeKey: `autoqueue:${item.id}`,
      });
    } catch (err) {
      console.warn(
        `[Vigil AutoApply] Could not queue ${item.title}:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  return { queued, dispatched, jobs };
}
