import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  cancelAutomationJob,
  claimDueJobs,
  completeAutomationJob,
  createScheduledJob,
  getAutomationConfig,
  getJobScreenshotFile,
  listAutomationJobs,
  recordJobCallback,
  retryAutomationJob,
  saveJobStepArtifact,
  verifyAutomationBearer,
} from './server/automation.ts';
import {
  dispatchAutomationJob,
  isLocalPlaywrightAvailableSync,
} from './server/localRunner.ts';
import {
  extractOpportunityFromUrl,
  generateTailoredApplicationPack,
  inspectOpportunityForm,
  isScanRunning,
  runDiscoveryScan,
} from './server/discovery.ts';
import {
  deleteStoredDocument,
  getStoredDocumentFile,
  listStoredDocuments,
  saveStoredDocument,
} from './server/files.ts';
import { formatGeminiError } from './server/gemini.ts';
import {
  clearServerNotifications,
  createServerNotification,
  getNotificationDeliveryStatus,
  getWebPushPublicKey,
  listServerNotifications,
  markServerNotificationsRead,
  removeWebPushSubscription,
  saveWebPushSubscription,
  sendTestWebPush,
} from './server/notifications.ts';
import { autoQueueDiscoveredOpportunities } from './server/autoApply.ts';
import { validateSafePublicUrl } from './server/fetcher.ts';
import { startDiscoveryScheduler } from './server/scheduler.ts';
import { CURATED_OFFICIAL_SOURCES } from './server/sources.ts';
import { readStore, writeStore, type ServerOpportunity } from './server/store.ts';
import { parseProfileDocument } from './server/profileParser.ts';
import {
  normalizeWritingTone,
  rewriteWholeProfile,
  writeCoverLetter,
  writeOrRewriteField,
} from './server/writer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Lightweight in-memory per-IP rate limiting for discovery & extraction endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) return false;
  bucket.count += 1;
  return true;
}

function getClientKey(req: Request, scope: string): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return `${scope}:${ip}`;
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  // Allow larger base64 payloads strictly on document uploads, CV parsing, and step screenshots
  app.use('/api/documents', express.json({ limit: '12mb' }));
  app.use('/api/profile/parse-document', express.json({ limit: '12mb' }));
  app.use('/api/automation/step', express.json({ limit: '6mb' }));
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'vigil',
      discoveryConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      scanInProgress: isScanRunning(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/discovery/status', (_req: Request, res: Response) => {
    const store = readStore();
    res.json({
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      scanInProgress: isScanRunning(),
      config: store.config,
      curatedSources: CURATED_OFFICIAL_SOURCES,
      discoveredCount: store.discovered.length,
      recentDiscovered: store.discovered.slice(0, 80),
      runs: store.runs.slice(0, 12),
    });
  });

  app.post('/api/discovery/config', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const store = readStore();

    const allowedCadence = ['hourly', 'every_3h', 'every_6h', 'daily', 'weekdays', 'weekly'];
    const cadence =
      typeof body.cadence === 'string' && allowedCadence.includes(body.cadence)
        ? (body.cadence as 'hourly' | 'every_3h' | 'every_6h' | 'daily' | 'weekdays' | 'weekly')
        : store.config.cadence;

    const time =
      typeof body.time === 'string' && /^\d{2}:\d{2}$/.test(body.time)
        ? body.time
        : store.config.time;

    const minMatch =
      typeof body.minMatch === 'number'
        ? Math.max(0, Math.min(95, Math.round(body.minMatch)))
        : store.config.minMatch;

    const kinds = Array.isArray(body.kinds)
      ? body.kinds.map((k) => String(k).trim()).filter(Boolean).slice(0, 16)
      : store.config.kinds;

    const dest = Array.isArray(body.dest)
      ? body.dest.map((d) => String(d).trim()).filter(Boolean).slice(0, 12)
      : store.config.dest;

    const customSources = Array.isArray(body.sources)
      ? body.sources
          .filter(
            (s): s is { id: string; name: string; url: string; enabled: boolean } =>
              Boolean(
                s &&
                  typeof s === 'object' &&
                  typeof (s as { url?: unknown }).url === 'string' &&
                  /^https?:\/\//i.test((s as { url: string }).url)
              )
          )
          .slice(0, 30)
          .map((s) => ({
            id: String(s.id || '').slice(0, 40),
            name: String(s.name || '').slice(0, 80),
            url: String(s.url).slice(0, 400),
            enabled: Boolean(s.enabled),
          }))
      : store.config.customSources;

    const allowedWorkModes = ['any', 'remote', 'hybrid', 'onsite'];
    const workMode =
      typeof body.workMode === 'string' && allowedWorkModes.includes(body.workMode)
        ? (body.workMode as 'any' | 'remote' | 'hybrid' | 'onsite')
        : store.config.workMode || 'any';

    const allowedFundingPrefs = ['any', 'paid', 'fully_funded', 'stipend'];
    const fundingPref =
      typeof body.fundingPref === 'string' && allowedFundingPrefs.includes(body.fundingPref)
        ? (body.fundingPref as 'any' | 'paid' | 'fully_funded' | 'stipend')
        : store.config.fundingPref || 'any';

    const domains = Array.isArray(body.domains)
      ? body.domains.map((d) => String(d).trim().slice(0, 60)).filter(Boolean).slice(0, 15)
      : store.config.domains || [];

    const autoApplyMaxPerRun =
      typeof body.autoApplyMaxPerRun === 'number' && Number.isFinite(body.autoApplyMaxPerRun)
        ? Math.max(1, Math.min(5, Math.round(body.autoApplyMaxPerRun)))
        : store.config.autoApplyMaxPerRun || 3;

    const SECRET_LABEL_RE = /\b(password|passcode|pin\b|secret|token|api[\s_-]?key|cvv|card\s*number|private\s*key)\b/i;
    const rawVault =
      body.vaultSummary && typeof body.vaultSummary === 'object'
        ? (body.vaultSummary as Record<string, unknown>)
        : null;
    const vaultSummary = rawVault
      ? {
          extra: Array.isArray(rawVault.extra)
            ? rawVault.extra
                .map((item) => {
                  const row = item as { l?: unknown; v?: unknown };
                  return {
                    l: String(row?.l || '').trim().slice(0, 100),
                    v: String(row?.v || '').trim().slice(0, 400),
                  };
                })
                .filter((row) => row.l && row.v && !SECRET_LABEL_RE.test(row.l))
                .slice(0, 25)
            : store.config.vaultSummary?.extra || [],
          essays: Array.isArray(rawVault.essays)
            ? rawVault.essays
                .map((item) => {
                  const row = item as { title?: unknown; body?: unknown };
                  return {
                    title: String(row?.title || '').trim().slice(0, 120),
                    body: String(row?.body || '').trim().slice(0, 2500),
                  };
                })
                .filter((row) => row.title || row.body)
                .slice(0, 12)
            : store.config.vaultSummary?.essays || [],
          referees: Array.isArray(rawVault.referees)
            ? rawVault.referees
                .map((item) => {
                  const row = item as { name?: unknown; role?: unknown; email?: unknown; relation?: unknown };
                  return {
                    name: String(row?.name || '').trim().slice(0, 100),
                    role: String(row?.role || '').trim().slice(0, 120),
                    email: String(row?.email || '').trim().slice(0, 160),
                    relation: String(row?.relation || '').trim().slice(0, 120),
                  };
                })
                .filter((row) => row.name || row.email)
                .slice(0, 8)
            : store.config.vaultSummary?.referees || [],
          awards: Array.isArray(rawVault.awards)
            ? rawVault.awards
                .map((item) => {
                  const row = item as { title?: unknown; issuer?: unknown; year?: unknown; note?: unknown };
                  return {
                    title: String(row?.title || '').trim().slice(0, 120),
                    issuer: String(row?.issuer || '').trim().slice(0, 120),
                    year: String(row?.year || '').trim().slice(0, 20),
                    note: String(row?.note || '').trim().slice(0, 300),
                  };
                })
                .filter((row) => row.title)
                .slice(0, 12)
            : store.config.vaultSummary?.awards || [],
        }
      : store.config.vaultSummary;

    const rawSummary =
      body.profileSummary && typeof body.profileSummary === 'object'
        ? (body.profileSummary as Record<string, unknown>)
        : null;
    const profileSummary = rawSummary
      ? {
          name: String(rawSummary.name || '').slice(0, 100),
          email: String(rawSummary.email || '').slice(0, 160),
          phone: String(rawSummary.phone || '').slice(0, 60),
          country: String(rawSummary.country || '').slice(0, 80),
          city: String(rawSummary.city || '').slice(0, 80),
          address: String(rawSummary.address || '').slice(0, 240),
          nationality: String(rawSummary.nationality || '').slice(0, 80),
          dob: String(rawSummary.dob || '').slice(0, 40),
          languages: String(rawSummary.languages || '').slice(0, 120),
          school: String(rawSummary.school || '').slice(0, 120),
          course: String(rawSummary.course || '').slice(0, 120),
          gpa: String(rawSummary.gpa || '').slice(0, 60),
          gradYear: String(rawSummary.gradYear || '').slice(0, 20),
          testScores: String(rawSummary.testScores || '').slice(0, 120),
          linkedin: String(rawSummary.linkedin || '').slice(0, 240),
          github: String(rawSummary.github || '').slice(0, 240),
          portfolio: String(rawSummary.portfolio || '').slice(0, 240),
          skills: String(rawSummary.skills || '').slice(0, 300),
          interests: String(rawSummary.interests || '').slice(0, 300),
          experience: String(rawSummary.experience || '').slice(0, 800),
          careerGoals: String(rawSummary.careerGoals || '').slice(0, 400),
          financialNeed: String(rawSummary.financialNeed || '').slice(0, 80),
          availability: String(rawSummary.availability || '').slice(0, 80),
          bio: String(rawSummary.bio || '').slice(0, 600),
        }
      : store.config.profileSummary;

    const autoApplyMode =
      body.autoApplyMode === 'submit_approved' || body.autoApplyMode === 'fill_and_review'
        ? body.autoApplyMode
        : store.config.autoApplyMode || 'fill_and_review';

    store.config = {
      ...store.config,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : true,
      cadence,
      time,
      minMatch,
      autoApplyOnDiscover:
        typeof body.autoApplyOnDiscover === 'boolean'
          ? body.autoApplyOnDiscover
          : Boolean(store.config.autoApplyOnDiscover),
      autoApplyMode,
      autoApplyMaxPerRun,
      kinds,
      domains,
      level: typeof body.level === 'string' ? body.level.slice(0, 40) : store.config.level,
      dest,
      workMode,
      fundingPref,
      q: typeof body.q === 'string' ? body.q.slice(0, 500) : store.config.q,
      excludeKeywords:
        typeof body.excludeKeywords === 'string'
          ? body.excludeKeywords.slice(0, 400)
          : store.config.excludeKeywords || '',
      strictMatch:
        typeof body.strictMatch === 'boolean'
          ? body.strictMatch
          : store.config.strictMatch !== false,
      officialOnly:
        typeof body.officialOnly === 'boolean'
          ? body.officialOnly
          : Boolean(store.config.officialOnly),
      taste: sanitizeTaste(body.taste, store.config.taste),
      profileSummary,
      vaultSummary,
      customSources,
    };

    writeStore(store);
    res.json({ ok: true, config: store.config });
  });

  function sanitizeTaste(
    raw: unknown,
    fallback?: {
      mutedProviders: string[];
      mutedCategories: string[];
      mutedKeywords: string[];
      likedCategories: string[];
      likedProviders: string[];
      recentFeedback: Array<{
        title: string;
        provider?: string;
        category?: string;
        action: 'skip' | 'mute' | 'like';
        reason?: string;
        at: string;
      }>;
    }
  ) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return fallback || {
        mutedProviders: [],
        mutedCategories: [],
        mutedKeywords: [],
        likedCategories: [],
        likedProviders: [],
        recentFeedback: [],
      };
    }
    const obj = raw as Record<string, unknown>;
    const cleanArr = (val: unknown, max: number) =>
      Array.isArray(val)
        ? Array.from(
            new Set(
              val.map((item) => String(item || '').trim().slice(0, 80)).filter(Boolean)
            )
          ).slice(0, max)
        : [];
    return {
      mutedProviders: cleanArr(obj.mutedProviders, 40),
      mutedCategories: cleanArr(obj.mutedCategories, 20),
      mutedKeywords: cleanArr(obj.mutedKeywords, 40),
      likedCategories: cleanArr(obj.likedCategories, 20),
      likedProviders: cleanArr(obj.likedProviders, 40),
      recentFeedback: Array.isArray(obj.recentFeedback)
        ? obj.recentFeedback
            .map((e) => {
              const row = e as Record<string, unknown>;
              const action: 'skip' | 'mute' | 'like' =
                row?.action === 'mute' || row?.action === 'like' ? row.action : 'skip';
              return {
                title: String(row?.title || '').trim().slice(0, 140),
                ...(row?.provider ? { provider: String(row.provider).trim().slice(0, 80) } : {}),
                ...(row?.category ? { category: String(row.category).trim().slice(0, 60) } : {}),
                action,
                ...(row?.reason ? { reason: String(row.reason).trim().slice(0, 100) } : {}),
                at: String(row?.at || new Date().toISOString()).slice(0, 40),
              };
            })
            .filter((e) => e.title)
            .slice(0, 40)
        : [],
    };
  }

  app.post('/api/discovery/scan', async (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'scan'), 6, 60_000)) {
      res.status(429).json({
        error: 'Too many searches in a short time. Please wait a minute and try again.',
        code: 'RATE_LIMIT',
      });
      return;
    }

    try {
      const body = req.body as Record<string, unknown>;
      const profile =
        body.profile && typeof body.profile === 'object'
          ? (body.profile as Record<string, string>)
          : {};

      const trigger =
        body.trigger === 'onboarding' || body.trigger === 'scheduled'
          ? body.trigger
          : 'manual';

      const savedCfg = readStore().config;
      const allowedWorkModes = ['any', 'remote', 'hybrid', 'onsite'];
      const allowedFundingPrefs = ['any', 'paid', 'fully_funded', 'stipend'];
      const result = await runDiscoveryScan({
        kinds:
          Array.isArray(body.kinds) && body.kinds.length > 0
            ? body.kinds.map((k) => String(k)).slice(0, 16)
            : savedCfg.kinds,
        domains:
          Array.isArray(body.domains)
            ? body.domains.map((d) => String(d).trim().slice(0, 60)).filter(Boolean).slice(0, 15)
            : savedCfg.domains || [],
        level: String(body.level || savedCfg.level || 'Undergraduate').slice(0, 40),
        dest:
          Array.isArray(body.dest) && body.dest.length > 0
            ? body.dest.map((d) => String(d)).slice(0, 12)
            : savedCfg.dest,
        workMode:
          typeof body.workMode === 'string' && allowedWorkModes.includes(body.workMode)
            ? (body.workMode as 'any' | 'remote' | 'hybrid' | 'onsite')
            : savedCfg.workMode || 'any',
        fundingPref:
          typeof body.fundingPref === 'string' && allowedFundingPrefs.includes(body.fundingPref)
            ? (body.fundingPref as 'any' | 'paid' | 'fully_funded' | 'stipend')
            : savedCfg.fundingPref || 'any',
        q: String(body.q ?? savedCfg.q ?? '').slice(0, 500),
        excludeKeywords:
          typeof body.excludeKeywords === 'string'
            ? body.excludeKeywords.slice(0, 400)
            : savedCfg.excludeKeywords || '',
        strictMatch:
          typeof body.strictMatch === 'boolean'
            ? body.strictMatch
            : savedCfg.strictMatch !== false,
        officialOnly:
          typeof body.officialOnly === 'boolean'
            ? body.officialOnly
            : Boolean(savedCfg.officialOnly),
        minMatch: Math.max(
          0,
          Math.min(95, Number(body.minMatch) || savedCfg.minMatch || 60)
        ),
        taste: sanitizeTaste(body.taste, savedCfg.taste),
        profile: {
          name: String(profile.name || savedCfg.profileSummary?.name || '').slice(0, 100),
          country: String(profile.country || savedCfg.profileSummary?.country || '').slice(0, 80),
          city: String(profile.city || savedCfg.profileSummary?.city || '').slice(0, 80),
          nationality: String(profile.nationality || savedCfg.profileSummary?.nationality || '').slice(0, 80),
          languages: String(profile.languages || savedCfg.profileSummary?.languages || '').slice(0, 120),
          school: String(profile.school || savedCfg.profileSummary?.school || '').slice(0, 120),
          course: String(profile.course || savedCfg.profileSummary?.course || '').slice(0, 120),
          gpa: String(profile.gpa || savedCfg.profileSummary?.gpa || '').slice(0, 60),
          gradYear: String(profile.gradYear || savedCfg.profileSummary?.gradYear || '').slice(0, 20),
          testScores: String(profile.testScores || savedCfg.profileSummary?.testScores || '').slice(0, 120),
          skills: String(profile.skills || savedCfg.profileSummary?.skills || '').slice(0, 300),
          interests: String(profile.interests || savedCfg.profileSummary?.interests || '').slice(0, 300),
          experience: String(profile.experience || savedCfg.profileSummary?.experience || '').slice(0, 800),
          careerGoals: String(profile.careerGoals || savedCfg.profileSummary?.careerGoals || '').slice(0, 400),
          financialNeed: String(profile.financialNeed || savedCfg.profileSummary?.financialNeed || '').slice(0, 80),
          availability: String(profile.availability || savedCfg.profileSummary?.availability || '').slice(0, 80),
          bio: String(profile.bio || savedCfg.profileSummary?.bio || '').slice(0, 800),
        },
        sources: Array.isArray(body.sources)
          ? body.sources
              .filter(
                (s): s is { id: string; name: string; url: string; enabled: boolean } =>
                  Boolean(s && typeof s === 'object' && typeof (s as { url?: unknown }).url === 'string')
              )
              .slice(0, 30)
          : savedCfg.customSources,
        existingUrls: Array.isArray(body.existingUrls)
          ? body.existingUrls.map((u) => String(u)).slice(0, 200)
          : [],
        existingTitles: Array.isArray(body.existingTitles)
          ? body.existingTitles.map((t) => String(t)).slice(0, 200)
          : [],
        trigger,
      });

      let autoQueued = 0;
      if (trigger === 'scheduled' && result.items.length > 0) {
        createServerNotification({
          title: `${result.items.length} new match${result.items.length === 1 ? '' : 'es'} found`,
          body: `Top pick: ${result.items[0].title}${result.items[0].provider ? ` — ${result.items[0].provider}` : ''}`,
          level: 'success',
          dedupeKey: `scan:${result.run.id}`,
        });

        const latestCfg = readStore().config;
        if (latestCfg.autoApplyOnDiscover) {
          const autoRes = await autoQueueDiscoveredOpportunities(
            result.items,
            latestCfg,
            latestCfg.autoApplyMaxPerRun
          );
          autoQueued = autoRes.queued;
        }
      }

      res.json({ ...result, autoQueued });
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (req.body && (req.body as Record<string, unknown>).trigger === 'scheduled') {
        createServerNotification({
          title: 'Automatic search hit an error',
          body: formatted.message,
          level: 'error',
          dedupeKey: `scan_err:${new Date().toISOString().slice(0, 10)}`,
        });
      }
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
      });
    }
  });

  app.post('/api/opportunities/extract', async (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'extract'), 10, 60_000)) {
      res.status(429).json({
        error: 'Rate limit reached for link inspection. Please wait a minute.',
        code: 'RATE_LIMIT',
      });
      return;
    }

    try {
      const body = req.body as Record<string, unknown>;
      const url = typeof body.url === 'string' ? body.url.trim() : '';
      if (!url) {
        res.status(400).json({ error: 'URL is required.' });
        return;
      }

      const profile =
        body.profile && typeof body.profile === 'object'
          ? (body.profile as Record<string, string>)
          : {};
      const notes = typeof body.notes === 'string' ? body.notes.slice(0, 1500) : '';

      const extracted = await extractOpportunityFromUrl(url, profile, notes);
      res.json(extracted);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
      });
    }
  });

  app.post('/api/opportunities/inspect-form', async (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'inspect-form'), 12, 60_000)) {
      res.status(429).json({
        error: 'Too many form checks in a short time. Please wait a minute.',
        code: 'RATE_LIMIT',
      });
      return;
    }

    try {
      const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!url) {
        res.status(400).json({ error: 'URL is required.' });
        return;
      }
      const result = await inspectOpportunityForm(url);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not inspect that application form.',
      });
    }
  });

  // --- Uploaded Document Storage (for real Playwright file attachment) ---
  app.get('/api/documents', (_req: Request, res: Response) => {
    res.json({ documents: listStoredDocuments() });
  });

  app.post('/api/documents', (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'docs-upload'), 25, 60_000)) {
      res.status(429).json({
        error: 'Too many uploads in a short time. Please wait a minute.',
        code: 'RATE_LIMIT',
      });
      return;
    }
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const doc = saveStoredDocument({
        key: typeof body.key === 'string' ? body.key : undefined,
        label: typeof body.label === 'string' ? body.label : undefined,
        filename: typeof body.filename === 'string' ? body.filename : undefined,
        mimeType: typeof body.mimeType === 'string' ? body.mimeType : undefined,
        contentBase64: typeof body.contentBase64 === 'string' ? body.contentBase64 : undefined,
      });
      res.status(201).json({ document: doc });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not save uploaded document.',
      });
    }
  });

  app.delete('/api/documents/:id', (req: Request, res: Response) => {
    const ok = deleteStoredDocument(String(req.params.id || ''));
    if (!ok) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- CV / Transcript Auto-Fill Parser (server-side Gemini multimodal) ---
  app.post('/api/profile/parse-document', async (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'profile-parse'), 10, 60_000)) {
      res.status(429).json({
        error: 'Too many document scans in a short time. Please wait a minute.',
        code: 'RATE_LIMIT',
      });
      return;
    }
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const result = await parseProfileDocument({
        filename: typeof body.filename === 'string' ? body.filename : 'document',
        mimeType: typeof body.mimeType === 'string' ? body.mimeType : '',
        contentBase64: typeof body.contentBase64 === 'string' ? body.contentBase64 : undefined,
        textContent: typeof body.textContent === 'string' ? body.textContent : undefined,
      });
      res.json(result);
    } catch (err) {
      const statusCode =
        err && typeof err === 'object' && 'statusCode' in err && typeof (err as { statusCode?: unknown }).statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : null;
      if (statusCode && statusCode >= 400 && statusCode < 500) {
        res.status(statusCode).json({
          error: err instanceof Error ? err.message : 'Could not read that document.',
        });
        return;
      }
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
      });
    }
  });

  app.post('/api/applications/prepare', async (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'prepare'), 8, 60_000)) {
      res.status(429).json({
        error: 'Too many drafts requested at once. Please wait a minute.',
        code: 'RATE_LIMIT',
      });
      return;
    }

    try {
      const body = req.body as Record<string, unknown>;
      if (!body.opportunity || typeof body.opportunity !== 'object') {
        res.status(400).json({ error: 'Opportunity details are required.' });
        return;
      }

      const pack = await generateTailoredApplicationPack({
        opportunity: body.opportunity as Parameters<typeof generateTailoredApplicationPack>[0]['opportunity'],
        profile: (body.profile as Record<string, string | undefined>) || {},
        extra: Array.isArray(body.extra) ? body.extra.slice(0, 30) : [],
        essays: Array.isArray(body.essays) ? body.essays.slice(0, 10) : [],
        referees: Array.isArray(body.referees) ? body.referees.slice(0, 10) : [],
        awards: Array.isArray(body.awards) ? body.awards.slice(0, 15) : [],
        docs: Array.isArray(body.docs) ? body.docs.slice(0, 20) : [],
        tone: normalizeWritingTone(body.tone),
        styleNote: typeof body.styleNote === 'string' ? body.styleNote.slice(0, 300) : undefined,
      });

      res.json(pack);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
      });
    }
  });

  // --- Human-sounding AI writing & rewriting (field, cover letter, whole profile) ---
  app.post('/api/ai/write', async (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'ai-write'), 18, 60_000)) {
      res.status(429).json({
        error: 'Too many rewrite requests at once. Please wait a moment.',
        code: 'RATE_LIMIT',
      });
      return;
    }

    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const mode = typeof body.mode === 'string' ? body.mode.trim() : 'field';
      const profile = body.profile || {};
      const extra = Array.isArray(body.extra) ? body.extra.slice(0, 30) : [];
      const essays = Array.isArray(body.essays) ? body.essays.slice(0, 10) : [];
      const awards = Array.isArray(body.awards) ? body.awards.slice(0, 15) : [];
      const instruction = typeof body.instruction === 'string' ? body.instruction.slice(0, 300) : '';
      const tone = normalizeWritingTone(body.tone);
      const styleNote = typeof body.styleNote === 'string' ? body.styleNote.slice(0, 300) : undefined;

      if (mode === 'profile') {
        const result = await rewriteWholeProfile({
          profile,
          extra: extra as Array<{ id?: string; l?: string; v?: string }>,
          essays: essays as Array<{ title?: string; body?: string; isSample?: boolean }>,
          awards: awards as Array<{ title?: string; issuer?: string; year?: string; note?: string }>,
          instruction,
          tone,
          styleNote,
        });
        res.json(result);
        return;
      }

      if (mode === 'letter') {
        const rawOpp =
          body.opportunity && typeof body.opportunity === 'object'
            ? (body.opportunity as Record<string, unknown>)
            : null;
        if (!rawOpp || typeof rawOpp.title !== 'string' || !rawOpp.title.trim()) {
          res.status(400).json({ error: 'Opportunity details are required to write a letter.' });
          return;
        }
        const text = await writeCoverLetter({
          opportunity: {
            title: String(rawOpp.title).slice(0, 200),
            provider: String(rawOpp.provider || '').slice(0, 160),
            category: typeof rawOpp.category === 'string' ? rawOpp.category.slice(0, 60) : undefined,
            amount: typeof rawOpp.amount === 'string' ? rawOpp.amount.slice(0, 100) : undefined,
            deadline: typeof rawOpp.deadline === 'string' ? rawOpp.deadline.slice(0, 60) : undefined,
            fit: Array.isArray(rawOpp.fit) ? rawOpp.fit.map((s) => String(s).slice(0, 200)).slice(0, 6) : undefined,
          },
          currentLetter: typeof body.currentValue === 'string' ? body.currentValue.slice(0, 6000) : undefined,
          instruction,
          tone,
          styleNote,
          profile,
          extra: extra as Array<{ l?: string; label?: string; v?: string; value?: string }>,
          essays: essays as Array<{ title?: string; body?: string; isSample?: boolean }>,
          awards: awards as Array<{ title?: string; issuer?: string; year?: string; note?: string }>,
        });
        res.json({ text });
        return;
      }

      const fieldLabel = typeof body.fieldLabel === 'string' ? body.fieldLabel.trim().slice(0, 140) : '';
      if (!fieldLabel) {
        res.status(400).json({ error: 'Field label is required.' });
        return;
      }
      const rawOpp =
        body.opportunity && typeof body.opportunity === 'object'
          ? (body.opportunity as Record<string, unknown>)
          : undefined;

      const text = await writeOrRewriteField({
        fieldLabel,
        fieldKey: typeof body.fieldKey === 'string' ? body.fieldKey.slice(0, 60) : undefined,
        fieldType: typeof body.fieldType === 'string' ? body.fieldType.slice(0, 30) : undefined,
        currentValue: typeof body.currentValue === 'string' ? body.currentValue.slice(0, 4000) : undefined,
        instruction,
        tone,
        styleNote,
        profile,
        extra: extra as Array<{ l?: string; label?: string; v?: string; value?: string }>,
        essays: essays as Array<{ title?: string; body?: string; isSample?: boolean }>,
        awards: awards as Array<{ title?: string; issuer?: string; year?: string; note?: string }>,
        opportunity: rawOpp
          ? {
              title: typeof rawOpp.title === 'string' ? rawOpp.title.slice(0, 200) : undefined,
              provider: typeof rawOpp.provider === 'string' ? rawOpp.provider.slice(0, 160) : undefined,
              category: typeof rawOpp.category === 'string' ? rawOpp.category.slice(0, 60) : undefined,
              fit: Array.isArray(rawOpp.fit) ? rawOpp.fit.map((s) => String(s).slice(0, 200)).slice(0, 6) : undefined,
            }
          : undefined,
      });
      res.json({ text });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
      });
    }
  });

  // --- Persistent Notifications Feed ---
  app.get('/api/notifications', (_req: Request, res: Response) => {
    res.json({
      notifications: listServerNotifications(),
      delivery: getNotificationDeliveryStatus(),
    });
  });

  app.post('/api/notifications/read', (req: Request, res: Response) => {
    const ids = Array.isArray(req.body?.ids)
      ? req.body.ids.map((id: unknown) => String(id)).slice(0, 80)
      : undefined;
    const updated = markServerNotificationsRead(ids);
    res.json({ ok: true, updated });
  });

  app.delete('/api/notifications', (_req: Request, res: Response) => {
    clearServerNotifications();
    res.json({ ok: true });
  });

  // --- Native Browser Push Notifications (Web Push / VAPID) ---
  app.get('/api/push/public-key', (_req: Request, res: Response) => {
    try {
      res.json({ publicKey: getWebPushPublicKey() });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not initialize push keys.',
      });
    }
  });

  app.post('/api/push/subscribe', (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'push-sub'), 20, 60_000)) {
      res.status(429).json({ error: 'Too many push subscription updates.' });
      return;
    }
    try {
      const result = saveWebPushSubscription({
        endpoint: req.body?.endpoint,
        keys: req.body?.keys,
        userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
      });
      res.status(201).json({ ...result, delivery: getNotificationDeliveryStatus() });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid push subscription.',
      });
    }
  });

  app.post('/api/push/unsubscribe', (req: Request, res: Response) => {
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
    const result = removeWebPushSubscription(endpoint);
    res.json({ ...result, delivery: getNotificationDeliveryStatus() });
  });

  app.post('/api/push/test', async (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'push-test'), 5, 60_000)) {
      res.status(429).json({ error: 'Wait a minute before sending another test push.' });
      return;
    }
    try {
      const result = await sendTestWebPush();
      res.json({ ...result, delivery: getNotificationDeliveryStatus() });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not send test push notification.',
      });
    }
  });

  // --- Scheduled Playwright Automation & GitHub Actions Routes ---

  app.get('/api/automation/jobs', (_req: Request, res: Response) => {
    const cfg = getAutomationConfig();
    const localRunnerAvailable = isLocalPlaywrightAvailableSync();
    const preferGitHub = process.env.VIGIL_PREFER_GITHUB_RUNNER === 'true';
    const runnerMode: 'github_actions' | 'built_in' | 'unavailable' =
      cfg.githubDispatchConfigured && (preferGitHub || !localRunnerAvailable)
        ? 'github_actions'
        : localRunnerAvailable
          ? 'built_in'
          : 'unavailable';
    res.json({
      ...cfg,
      localRunnerAvailable,
      runnerMode,
      jobs: listAutomationJobs(),
    });
  });

  app.post('/api/automation/jobs', async (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'auto-schedule'), 20, 60_000)) {
      res.status(429).json({
        error: 'Too many schedule updates. Please wait a minute.',
        code: 'RATE_LIMIT',
      });
      return;
    }

    try {
      const job = await createScheduledJob((req.body || {}) as Record<string, unknown>);
      res.status(201).json({ job });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not schedule automation run.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/automation/jobs/:id/cancel', (req: Request, res: Response) => {
    const job = cancelAutomationJob(String(req.params.id || ''));
    if (!job) {
      res.status(404).json({ error: 'Scheduled run not found.' });
      return;
    }
    res.json({ job });
  });

  app.post('/api/automation/jobs/:id/complete', (req: Request, res: Response) => {
    const job = completeAutomationJob(String(req.params.id || ''));
    if (!job) {
      res.status(404).json({ error: 'Scheduled run not found.' });
      return;
    }
    res.json({ job });
  });

  app.post('/api/automation/jobs/:id/dispatch', async (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'auto-dispatch'), 10, 60_000)) {
      res.status(429).json({
        error: 'Too many manual triggers. Please wait a minute.',
        code: 'RATE_LIMIT',
      });
      return;
    }

    try {
      const result = await dispatchAutomationJob(String(req.params.id || ''));
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not trigger automation run.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/automation/jobs/:id/retry', async (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'auto-retry'), 10, 60_000)) {
      res.status(429).json({
        error: 'Too many retries. Please wait a minute.',
        code: 'RATE_LIMIT',
      });
      return;
    }

    const jobId = String(req.params.id || '');
    const rawMode = typeof req.body?.mode === 'string' ? req.body.mode : undefined;
    const modeOverride =
      rawMode === 'fill_and_review' ||
      rawMode === 'submit_approved' ||
      rawMode === 'preflight_check' ||
      rawMode === 'scan_fields'
        ? rawMode
        : undefined;
    const reset = retryAutomationJob(jobId, modeOverride);
    if (!reset) {
      res.status(404).json({ error: 'Scheduled run not found.' });
      return;
    }

    try {
      const result = await dispatchAutomationJob(jobId);
      res.json({ ...result, job: result.job || reset });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not dispatch retry.';
      res.status(400).json({ error: message, job: reset });
    }
  });

  // Machine-to-machine endpoints called exclusively by GitHub Actions with VIGIL_AUTOMATION_SECRET
  app.get('/api/automation/due', (req: Request, res: Response) => {
    const auth = verifyAutomationBearer(req.headers.authorization);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.message });
      return;
    }
    const jobId = typeof req.query.job_id === 'string' ? req.query.job_id.trim() : undefined;
    const jobs = claimDueJobs(jobId || undefined);
    res.json({ jobs, claimedAt: new Date().toISOString() });
  });

  app.get('/api/automation/jobs/:id/screenshots/:shotId', (req: Request, res: Response) => {
    const file = getJobScreenshotFile(
      String(req.params.id || ''),
      String(req.params.shotId || '')
    );
    if (!file) {
      res.status(404).json({ error: 'Screenshot not found.' });
      return;
    }
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(file.filePath);
  });

  app.post('/api/automation/step', (req: Request, res: Response) => {
    const auth = verifyAutomationBearer(req.headers.authorization);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.message });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const jobId = typeof body.jobId === 'string' ? body.jobId.trim() : '';
    try {
      const artifact = saveJobStepArtifact(jobId, body);
      if (!artifact) {
        res.status(404).json({ error: 'Job not found.' });
        return;
      }
      res.json({ ok: true, artifact });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not save step screenshot.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/automation/callback', (req: Request, res: Response) => {
    const auth = verifyAutomationBearer(req.headers.authorization);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.message });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const jobId = typeof body.jobId === 'string' ? body.jobId.trim() : '';
    const updated = recordJobCallback(jobId, body);
    if (!updated) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json({ ok: true, job: updated });
  });

  // Single Bearer-protected endpoint for external apps to search & apply (or apply directly to a URL)
  app.post('/api/agent/run', async (req: Request, res: Response) => {
    const auth = verifyAutomationBearer(req.headers.authorization);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.message });
      return;
    }

    if (!checkRateLimit(getClientKey(req, 'agent-run'), 6, 60_000)) {
      res.status(429).json({
        error: 'Too many agent requests in a short time. Please wait a minute.',
        code: 'RATE_LIMIT',
      });
      return;
    }

    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const store = readStore();
      const savedCfg = store.config;

      const rawProfile =
        body.profile && typeof body.profile === 'object'
          ? (body.profile as Record<string, unknown>)
          : {};
      const mergedProfile: typeof savedCfg.profileSummary = { ...(savedCfg.profileSummary || {}) };
      const allowedProfileKeys = [
        'name',
        'email',
        'phone',
        'country',
        'city',
        'address',
        'nationality',
        'dob',
        'languages',
        'school',
        'course',
        'gpa',
        'gradYear',
        'testScores',
        'linkedin',
        'github',
        'portfolio',
        'skills',
        'interests',
        'careerGoals',
        'financialNeed',
        'availability',
        'bio',
      ] as const;
      for (const key of allowedProfileKeys) {
        if (typeof rawProfile[key] === 'string' && rawProfile[key].trim()) {
          mergedProfile[key] = rawProfile[key].trim().slice(0, key === 'bio' ? 600 : 240);
        }
      }

      const mode: 'fill_and_review' | 'submit_approved' =
        body.mode === 'submit_approved' || body.mode === 'fill_and_review'
          ? body.mode
          : savedCfg.autoApplyMode || 'fill_and_review';
      const maxApply = Math.max(1, Math.min(5, Math.floor(Number(body.maxApply) || 3)));
      const directUrl = typeof body.url === 'string' ? body.url.trim() : '';

      // Mode 1: Direct URL apply
      if (directUrl) {
        const safeUrl = (await validateSafePublicUrl(directUrl)).toString();
        let opp: ServerOpportunity;
        try {
          const extracted = await extractOpportunityFromUrl(
            safeUrl,
            mergedProfile,
            typeof body.notes === 'string' ? body.notes.slice(0, 400) : undefined
          );
          opp = extracted.opportunity;
        } catch {
          const host = new URL(safeUrl).hostname.replace(/^www\./, '');
          opp = {
            id: `ext_${Date.now()}`,
            title:
              typeof body.title === 'string' && body.title.trim()
                ? body.title.trim().slice(0, 180)
                : host,
            provider: host,
            category: 'Scholarship',
            amount: 'See site',
            deadline: '',
            url: safeUrl,
            tier: 'good',
            match: 80,
            fit: [],
            watch: '',
            minutes: 15,
            req: [],
            isOfficialSource: false,
            sourceVerified: false,
            discoveredAt: new Date().toISOString(),
            createdAt: Date.now(),
          };
        }

        const effectiveCfg = {
          ...savedCfg,
          autoApplyOnDiscover: true,
          autoApplyMode: mode,
          profileSummary: mergedProfile,
        };
        const autoRes = await autoQueueDiscoveredOpportunities([opp], effectiveCfg, 1);

        res.json({
          ok: true,
          action: 'apply_url',
          mode,
          opportunity: {
            id: opp.id,
            title: opp.title,
            provider: opp.provider,
            url: opp.url,
            fieldsDetected: (opp.req || []).length,
          },
          autoQueued: autoRes.queued,
          dispatched: autoRes.dispatched,
          jobs: autoRes.jobs,
          ...(autoRes.skippedReason ? { skippedReason: autoRes.skippedReason } : {}),
        });
        return;
      }

      // Mode 2: Search + Apply using saved preferences (with optional overrides)
      const agentWorkModes = ['any', 'remote', 'hybrid', 'onsite'];
      const agentFundingPrefs = ['any', 'paid', 'fully_funded', 'stipend'];
      const scanResult = await runDiscoveryScan({
        kinds:
          Array.isArray(body.kinds) && body.kinds.length > 0
            ? body.kinds.map((k) => String(k).slice(0, 40)).slice(0, 16)
            : savedCfg.kinds,
        domains:
          Array.isArray(body.domains)
            ? body.domains.map((d) => String(d).trim().slice(0, 60)).filter(Boolean).slice(0, 15)
            : savedCfg.domains || [],
        level:
          typeof body.level === 'string' && body.level.trim()
            ? body.level.trim().slice(0, 40)
            : savedCfg.level || 'Undergraduate',
        dest:
          Array.isArray(body.dest) && body.dest.length > 0
            ? body.dest.map((d) => String(d).slice(0, 40)).slice(0, 12)
            : savedCfg.dest,
        workMode:
          typeof body.workMode === 'string' && agentWorkModes.includes(body.workMode)
            ? (body.workMode as 'any' | 'remote' | 'hybrid' | 'onsite')
            : savedCfg.workMode || 'any',
        fundingPref:
          typeof body.fundingPref === 'string' && agentFundingPrefs.includes(body.fundingPref)
            ? (body.fundingPref as 'any' | 'paid' | 'fully_funded' | 'stipend')
            : savedCfg.fundingPref || 'any',
        q: typeof body.q === 'string' ? body.q.slice(0, 500) : savedCfg.q || '',
        excludeKeywords:
          typeof body.excludeKeywords === 'string'
            ? body.excludeKeywords.slice(0, 400)
            : savedCfg.excludeKeywords || '',
        strictMatch:
          typeof body.strictMatch === 'boolean'
            ? body.strictMatch
            : savedCfg.strictMatch !== false,
        officialOnly:
          typeof body.officialOnly === 'boolean'
            ? body.officialOnly
            : Boolean(savedCfg.officialOnly),
        minMatch: Math.max(
          0,
          Math.min(95, Number(body.minMatch) || savedCfg.minMatch || 60)
        ),
        profile: mergedProfile,
        sources: Array.isArray(body.sources)
          ? body.sources
              .filter(
                (s): s is { id: string; name: string; url: string; enabled: boolean } =>
                  Boolean(
                    s &&
                      typeof s === 'object' &&
                      typeof (s as { url?: unknown }).url === 'string' &&
                      /^https?:\/\//i.test((s as { url: string }).url)
                  )
              )
              .slice(0, 30)
          : savedCfg.customSources,
        existingUrls: store.discovered.map((i) => i.url),
        existingTitles: store.discovered.map((i) => i.title),
        trigger: 'scheduled',
      });

      if (scanResult.items.length > 0) {
        createServerNotification({
          title: `${scanResult.items.length} new match${scanResult.items.length === 1 ? '' : 'es'} found`,
          body: `Top pick: ${scanResult.items[0].title}${scanResult.items[0].provider ? ` — ${scanResult.items[0].provider}` : ''}`,
          level: 'success',
          dedupeKey: `scan:${scanResult.run.id}`,
        });
      }

      const effectiveCfg = {
        ...savedCfg,
        autoApplyOnDiscover: true,
        autoApplyMode: mode,
        profileSummary: mergedProfile,
      };
      const autoRes = await autoQueueDiscoveredOpportunities(
        scanResult.items,
        effectiveCfg,
        maxApply
      );

      res.json({
        ok: true,
        action: 'search_and_apply',
        mode,
        runId: scanResult.run.id,
        found: scanResult.items.length,
        matches: scanResult.items.slice(0, 10).map((item) => ({
          id: item.id,
          title: item.title,
          provider: item.provider,
          url: item.url,
          match: item.match,
          deadline: item.deadline,
        })),
        autoQueued: autoRes.queued,
        dispatched: autoRes.dispatched,
        jobs: autoRes.jobs,
        ...(autoRes.skippedReason ? { skippedReason: autoRes.skippedReason } : {}),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Agent run failed.';
      const status = /not allowed|invalid|http|url/i.test(message) ? 400 : 500;
      res.status(status).json({ error: message });
    }
  });

  // Bearer-protected real file download for Playwright runner auto-upload
  app.get('/api/automation/documents/:id', (req: Request, res: Response) => {
    const auth = verifyAutomationBearer(req.headers.authorization);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.message });
      return;
    }
    const found = getStoredDocumentFile(String(req.params.id || ''));
    if (!found) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.setHeader('Content-Type', found.meta.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${found.meta.filename.replace(/"/g, '')}"`
    );
    res.sendFile(found.filePath);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vigil server listening on http://localhost:${PORT}`);
    startDiscoveryScheduler();
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

createServer().catch((err) => {
  console.error('Failed to start Vigil server:', err);
  process.exit(1);
});
