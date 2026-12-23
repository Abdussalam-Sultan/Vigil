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
  dispatchGitHubWorkflow,
  getAutomationConfig,
  listAutomationJobs,
  recordJobCallback,
  verifyAutomationBearer,
} from './server/automation.ts';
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
import { startDiscoveryScheduler } from './server/scheduler.ts';
import { CURATED_OFFICIAL_SOURCES } from './server/sources.ts';
import { readStore, writeStore } from './server/store.ts';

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
  // Allow larger base64 payloads strictly on document uploads while keeping other routes lean
  app.use('/api/documents', express.json({ limit: '12mb' }));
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
      recentDiscovered: store.discovered.slice(0, 20),
      runs: store.runs.slice(0, 12),
    });
  });

  app.post('/api/discovery/config', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const store = readStore();

    const allowedCadence = ['daily', 'weekdays', 'weekly'];
    const cadence =
      typeof body.cadence === 'string' && allowedCadence.includes(body.cadence)
        ? (body.cadence as 'daily' | 'weekdays' | 'weekly')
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

    const profileSummary =
      body.profileSummary && typeof body.profileSummary === 'object'
        ? {
            country: String((body.profileSummary as Record<string, unknown>).country || '').slice(0, 80),
            school: String((body.profileSummary as Record<string, unknown>).school || '').slice(0, 120),
            course: String((body.profileSummary as Record<string, unknown>).course || '').slice(0, 120),
            gpa: String((body.profileSummary as Record<string, unknown>).gpa || '').slice(0, 60),
          }
        : store.config.profileSummary;

    store.config = {
      ...store.config,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : true,
      cadence,
      time,
      minMatch,
      kinds,
      level: typeof body.level === 'string' ? body.level.slice(0, 40) : store.config.level,
      dest,
      q: typeof body.q === 'string' ? body.q.slice(0, 500) : store.config.q,
      profileSummary,
      customSources,
    };

    writeStore(store);
    res.json({ ok: true, config: store.config });
  });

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

      const result = await runDiscoveryScan({
        kinds: Array.isArray(body.kinds)
          ? body.kinds.map((k) => String(k)).slice(0, 16)
          : [],
        level: String(body.level || 'Undergraduate').slice(0, 40),
        dest: Array.isArray(body.dest)
          ? body.dest.map((d) => String(d)).slice(0, 12)
          : [],
        q: String(body.q || '').slice(0, 500),
        minMatch: Math.max(0, Math.min(95, Number(body.minMatch) || 60)),
        profile: {
          name: String(profile.name || '').slice(0, 100),
          country: String(profile.country || '').slice(0, 80),
          school: String(profile.school || '').slice(0, 120),
          course: String(profile.course || '').slice(0, 120),
          gpa: String(profile.gpa || '').slice(0, 60),
          bio: String(profile.bio || '').slice(0, 800),
        },
        sources: Array.isArray(body.sources)
          ? body.sources
              .filter(
                (s): s is { id: string; name: string; url: string; enabled: boolean } =>
                  Boolean(s && typeof s === 'object' && typeof (s as { url?: unknown }).url === 'string')
              )
              .slice(0, 30)
          : [],
        existingUrls: Array.isArray(body.existingUrls)
          ? body.existingUrls.map((u) => String(u)).slice(0, 200)
          : [],
        existingTitles: Array.isArray(body.existingTitles)
          ? body.existingTitles.map((t) => String(t)).slice(0, 200)
          : [],
        trigger,
      });

      res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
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

  // --- Scheduled Playwright Automation & GitHub Actions Routes ---

  app.get('/api/automation/jobs', (_req: Request, res: Response) => {
    res.json({
      ...getAutomationConfig(),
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
      const result = await dispatchGitHubWorkflow(String(req.params.id || ''));
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not trigger automation run.';
      res.status(400).json({ error: message });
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
