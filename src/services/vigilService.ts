import type {
  ApplicationPack,
  DiscoveryRunLog,
  DiscoveryStatusResponse,
  Opportunity,
  VigilState,
} from '../types/vigil';
import {
  missingRequirements,
  resolveDocsForItem,
  resolveFieldValue,
  resolveProfileForItem,
} from '../utils/vigil';

export interface ScanResponse {
  items: Opportunity[];
  run: DiscoveryRunLog;
}

export interface ExtractResponse {
  opportunity: Opportunity;
  fetchMethod: 'direct_html' | 'url_context';
  robotsNote?: string;
}

export interface FormInspectionResponse {
  url: string;
  finalUrl: string;
  title?: string;
  formScanStatus: 'verified_html' | 'external_form' | 'js_challenge' | 'needs_browser_scan';
  formScanComplete: boolean;
  notice: string;
  fields: import('../types/vigil').RequirementField[];
  applyLinks: string[];
}

export interface UploadedDocumentResponse {
  id: string;
  key: string;
  label: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

async function parseJsonOrThrow<T>(res: Response, fallbackMessage: string): Promise<T> {
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      (payload as { error?: string })?.error || `${fallbackMessage} (HTTP ${res.status})`;
    const err = new Error(message) as Error & { status?: number; code?: string };
    err.status = res.status;
    err.code = (payload as { code?: string })?.code;
    throw err;
  }
  return payload as T;
}

export async function fetchDiscoveryStatus(): Promise<DiscoveryStatusResponse> {
  const res = await fetch('/api/discovery/status');
  return parseJsonOrThrow<DiscoveryStatusResponse>(
    res,
    'Could not load discovery status'
  );
}

export async function syncDiscoveryConfig(state: VigilState): Promise<void> {
  const res = await fetch('/api/discovery/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      enabled: state.done && state.autoSearch !== false,
      cadence: state.cadence,
      time: state.time,
      minMatch: state.minMatch,
      autoApplyOnDiscover: Boolean(state.autoApplyOnDiscover),
      autoApplyMode: state.autoApplyMode || 'fill_and_review',
      autoApplyMaxPerRun: state.autoApplyMaxPerRun ?? 3,
      kinds: state.kinds,
      domains: state.domains || [],
      level: state.level,
      dest: state.dest,
      workMode: state.workMode || 'any',
      fundingPref: state.fundingPref || 'any',
      q: state.q,
      excludeKeywords: state.excludeKeywords || '',
      strictMatch: state.strictMatch !== false,
      officialOnly: Boolean(state.officialOnly),
      taste: state.taste,
      sources: state.sources,
      profileSummary: {
        name: state.p.name || '',
        email: state.p.email || '',
        phone: state.p.phone || '',
        country: state.p.country || '',
        city: state.p.city || '',
        address: state.p.address || '',
        nationality: state.p.nationality || '',
        dob: state.p.dob || '',
        languages: state.p.languages || '',
        school: state.p.school || '',
        course: state.p.course || '',
        gpa: state.p.gpa || '',
        gradYear: state.p.gradYear || '',
        testScores: state.p.testScores || '',
        linkedin: state.p.linkedin || '',
        github: state.p.github || '',
        portfolio: state.p.portfolio || '',
        skills: state.p.skills || '',
        interests: state.p.interests || '',
        experience: state.p.experience || '',
        careerGoals: state.p.careerGoals || '',
        financialNeed: state.p.financialNeed || '',
        availability: state.p.availability || '',
        bio: state.p.bio || '',
      },
      vaultSummary: {
        extra: (state.extra || []).map((x) => ({ l: x.l, v: x.v })),
        essays: (state.essays || []).map((e) => ({
          title: e.title,
          body: e.body,
          ...(e.isSample ? { isSample: true } : {}),
        })),
        referees: (state.referees || []).map((r) => ({
          name: r.name,
          role: r.role,
          email: r.email,
          relation: r.relation,
        })),
        awards: (state.awards || []).map((a) => ({
          title: a.title,
          issuer: a.issuer,
          year: a.year,
          note: a.note,
        })),
        writingTone: state.writingTone || 'natural',
        writingStyleNote: state.writingStyleNote || '',
      },
    }),
  });
  await parseJsonOrThrow(res, 'Could not save discovery schedule');
}

export async function scanOpportunities(
  state: VigilState,
  trigger: 'manual' | 'onboarding' | 'scheduled' = 'manual',
  signal?: AbortSignal
): Promise<ScanResponse> {
  const res = await fetch('/api/discovery/scan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      kinds: state.kinds,
      domains: state.domains || [],
      level: state.level,
      dest: state.dest,
      workMode: state.workMode || 'any',
      fundingPref: state.fundingPref || 'any',
      q: state.q,
      excludeKeywords: state.excludeKeywords || '',
      strictMatch: state.strictMatch !== false,
      officialOnly: Boolean(state.officialOnly),
      minMatch: state.minMatch,
      taste: state.taste,
      profile: {
        name: state.p.name || '',
        country: state.p.country || '',
        city: state.p.city || '',
        nationality: state.p.nationality || '',
        languages: state.p.languages || '',
        school: state.p.school || '',
        course: state.p.course || '',
        gpa: state.p.gpa || '',
        gradYear: state.p.gradYear || '',
        testScores: state.p.testScores || '',
        skills: state.p.skills || '',
        interests: state.p.interests || '',
        experience: state.p.experience || '',
        careerGoals: state.p.careerGoals || '',
        financialNeed: state.p.financialNeed || '',
        availability: state.p.availability || '',
        bio: state.p.bio || '',
      },
      sources: state.sources,
      existingUrls: state.items.map((i) => i.url),
      existingTitles: state.items.map((i) => i.title),
      trigger,
    }),
  });

  const data = await parseJsonOrThrow<{
    items: Array<Omit<Opportunity, 'st' | 'ans'>>;
    run: DiscoveryRunLog;
  }>(res, 'Live discovery search failed');

  return {
    items: (data.items || []).map((item) => ({
      ...item,
      st: 'new',
      ans: {},
    })),
    run: data.run,
  };
}

export async function extractOpportunityUrl(
  url: string,
  state: VigilState,
  notes?: string,
  signal?: AbortSignal
): Promise<ExtractResponse> {
  const res = await fetch('/api/opportunities/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      url,
      notes,
      profile: {
        name: state.p.name || '',
        country: state.p.country || '',
        nationality: state.p.nationality || '',
        school: state.p.school || '',
        course: state.p.course || '',
        gpa: state.p.gpa || '',
        skills: state.p.skills || '',
        interests: state.p.interests || '',
      },
    }),
  });

  const data = await parseJsonOrThrow<{
    opportunity: Omit<Opportunity, 'st' | 'ans'>;
    fetchMethod: 'direct_html' | 'url_context';
    robotsNote?: string;
  }>(res, 'Could not inspect that link');

  return {
    opportunity: {
      ...data.opportunity,
      st: 'new',
      ans: notes ? { custom_notes: notes } : {},
      isCustom: true,
    },
    fetchMethod: data.fetchMethod,
    robotsNote: data.robotsNote,
  };
}

export async function generateApplicationPack(
  item: Opportunity,
  state: VigilState,
  signal?: AbortSignal
): Promise<ApplicationPack> {
  const res = await fetch('/api/applications/prepare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      opportunity: {
        title: item.title,
        provider: item.provider,
        category: item.category,
        amount: item.amount,
        deadline: item.deadline,
        url: item.url,
        fit: item.fit,
        req: item.req,
        ans: item.ans,
      },
      profile: resolveProfileForItem(state, item),
      extra: state.extra.map((x) => ({ l: x.l, v: x.v })),
      essays: state.essays.map((e) => ({
        title: e.title,
        body: e.body,
        ...(e.isSample ? { isSample: true } : {}),
      })),
      referees: state.referees.map((r) => ({
        name: r.name,
        role: r.role,
        email: r.email,
        relation: r.relation,
      })),
      awards: state.awards.map((a) => ({
        title: a.title,
        issuer: a.issuer,
        year: a.year,
        note: a.note,
      })),
      docs: resolveDocsForItem(state, item).map((d) => ({ l: d.l, n: d.n })),
      tone: state.writingTone || 'natural',
      styleNote: state.writingStyleNote || '',
    }),
  });

  return parseJsonOrThrow<ApplicationPack>(
    res,
    'Could not generate application draft'
  );
}

export async function fetchAutomationStatus(): Promise<
  import('../types/vigil').AutomationStatusResponse
> {
  const res = await fetch('/api/automation/jobs');
  return parseJsonOrThrow(res, 'Could not load scheduled automation runs');
}

export async function scheduleAutomationRun(
  item: Opportunity,
  state: VigilState,
  scheduledForIso: string,
  mode: import('../types/vigil').AutomationMode
): Promise<import('../types/vigil').AutomationJobSummary> {
  const pack = item.pack || { statement: '', answers: [], checklist: [] };
  const resolvedProfile = resolveProfileForItem(state, item);
  const resolvedFieldAnswers: Array<{ key: string; label: string; value: string; type: string }> =
    (item.req || [])
      .filter((r) => r.t !== 'file')
      .map((r) => {
        const resolved = resolveFieldValue(state, item, r.k, r.t, r.l);
        const value = resolved.value || pack.fieldAnswers?.[r.k]?.trim() || '';
        return value ? { key: r.k, label: r.l, value, type: r.t } : null;
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const answersForRunner =
    resolvedFieldAnswers.length > 0
      ? resolvedFieldAnswers.map((f) => ({ q: f.label, a: f.value }))
      : pack.answers || [];

  const res = await fetch('/api/automation/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      opportunityId: item.id,
      title: item.title,
      provider: item.provider,
      url: item.url,
      deadline: item.deadline,
      mode,
      scheduledFor: scheduledForIso,
      payload: {
        profile: resolvedProfile,
        extra: state.extra.map((x) => ({ label: x.l, value: x.v })),
        referees: state.referees.map((r) => ({
          name: r.name,
          role: r.role,
          email: r.email,
          relation: r.relation,
        })),
        awards: state.awards.map((a) => ({
          title: a.title,
          issuer: a.issuer,
          year: a.year,
          note: a.note,
        })),
        statement: pack.statement,
        fieldAnswers: resolvedFieldAnswers,
        answers: answersForRunner,
        formScanComplete: item.formScanComplete === true,
        submissionReady:
          item.formScanComplete === true && missingRequirements(state, item).length === 0,
        checklist: pack.checklist || [],
        applyLinks: (item.applyLinks || []).slice(0, 6),
        documents: resolveDocsForItem(state, item).map((d) => ({
          id: d.serverId,
          key: d.k,
          label: d.l,
          filename: d.n,
          mimeType: d.mimeType,
        })),
      },
    }),
  });
  const data = await parseJsonOrThrow<{
    job: import('../types/vigil').AutomationJobSummary;
  }>(res, 'Could not schedule automation run');
  return data.job;
}

export async function cancelScheduledRun(
  jobId: string
): Promise<import('../types/vigil').AutomationJobSummary> {
  const res = await fetch(`/api/automation/jobs/${encodeURIComponent(jobId)}/cancel`, {
    method: 'POST',
  });
  const data = await parseJsonOrThrow<{
    job: import('../types/vigil').AutomationJobSummary;
  }>(res, 'Could not cancel scheduled run');
  return data.job;
}

export async function completeScheduledRun(
  jobId: string
): Promise<import('../types/vigil').AutomationJobSummary> {
  const res = await fetch(`/api/automation/jobs/${encodeURIComponent(jobId)}/complete`, {
    method: 'POST',
  });
  const data = await parseJsonOrThrow<{
    job: import('../types/vigil').AutomationJobSummary;
  }>(res, 'Could not mark run completed');
  return data.job;
}

export async function triggerScheduledRunNow(jobId: string): Promise<{
  dispatched: boolean;
  reason?: string;
  job?: import('../types/vigil').AutomationJobSummary;
}> {
  const res = await fetch(`/api/automation/jobs/${encodeURIComponent(jobId)}/dispatch`, {
    method: 'POST',
  });
  return parseJsonOrThrow(res, 'Could not start automation run');
}

export async function retryScheduledRun(
  jobId: string,
  mode?: import('../types/vigil').AutomationMode
): Promise<{
  dispatched: boolean;
  reason?: string;
  job?: import('../types/vigil').AutomationJobSummary;
}> {
  const res = await fetch(`/api/automation/jobs/${encodeURIComponent(jobId)}/retry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(mode ? { mode } : {}),
  });
  return parseJsonOrThrow(res, 'Could not retry automation run');
}

export async function inspectOpportunityFormUrl(
  url: string,
  signal?: AbortSignal
): Promise<FormInspectionResponse> {
  const res = await fetch('/api/opportunities/inspect-form', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({ url }),
  });
  return parseJsonOrThrow<FormInspectionResponse>(
    res,
    'Could not inspect the application form'
  );
}

function blobToBase64(blob: Blob, labelName: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Could not read ${labelName}.`));
    reader.readAsDataURL(blob);
  });
}

export async function fetchServerDocuments(): Promise<UploadedDocumentResponse[]> {
  const res = await fetch('/api/documents');
  const data = await parseJsonOrThrow<{ documents: UploadedDocumentResponse[] }>(
    res,
    'Could not load stored documents'
  );
  return Array.isArray(data.documents) ? data.documents : [];
}

export async function uploadDocumentFile(
  key: string,
  label: string,
  file: File | Blob,
  filenameOverride?: string,
  mimeTypeOverride?: string
): Promise<UploadedDocumentResponse> {
  const filename =
    filenameOverride || (file instanceof File ? file.name : 'document.pdf');
  const mimeType =
    mimeTypeOverride || file.type || 'application/octet-stream';
  if (file.size > 8 * 1024 * 1024) {
    throw new Error(`${filename} is larger than the 8 MB limit.`);
  }
  const contentBase64 = await blobToBase64(file, filename);
  const res = await fetch('/api/documents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      key,
      label,
      filename,
      mimeType,
      contentBase64,
    }),
  });
  const data = await parseJsonOrThrow<{ document: UploadedDocumentResponse }>(
    res,
    `Could not upload ${filename}`
  );
  return data.document;
}

export async function deleteServerDocument(serverId: string): Promise<void> {
  const res = await fetch(`/api/documents/${encodeURIComponent(serverId)}`, {
    method: 'DELETE',
  });
  await parseJsonOrThrow(res, 'Could not remove stored document');
}

export async function fetchServerNotifications(): Promise<
  import('../types/vigil').NotificationsResponse
> {
  const res = await fetch('/api/notifications');
  return parseJsonOrThrow(res, 'Could not load notifications');
}

export async function markServerNotificationsRead(ids?: string[]): Promise<void> {
  const res = await fetch('/api/notifications/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ids ? { ids } : {}),
  });
  await parseJsonOrThrow(res, 'Could not mark notifications read');
}

export async function clearServerNotifications(): Promise<void> {
  const res = await fetch('/api/notifications', { method: 'DELETE' });
  await parseJsonOrThrow(res, 'Could not clear notifications');
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function subscribeBrowserPush(): Promise<
  import('../types/vigil').NotificationDeliveryStatus | null
> {
  if (!isWebPushSupported()) return null;

  const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;

  const keyRes = await fetch('/api/push/public-key');
  const { publicKey } = await parseJsonOrThrow<{ publicKey: string }>(
    keyRes,
    'Could not load push notification key'
  );

  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(subscription.toJSON()),
  });
  const data = await parseJsonOrThrow<{
    ok: true;
    count: number;
    delivery: import('../types/vigil').NotificationDeliveryStatus;
  }>(res, 'Could not register browser push notifications');

  return data.delivery;
}

export async function unsubscribeBrowserPush(): Promise<
  import('../types/vigil').NotificationDeliveryStatus | null
> {
  if (!isWebPushSupported()) return null;

  const reg = await navigator.serviceWorker.getRegistration('/sw.js');
  const existing = await reg?.pushManager.getSubscription();
  if (!existing) return null;

  const endpoint = existing.endpoint;
  await existing.unsubscribe().catch(() => {});

  const res = await fetch('/api/push/unsubscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint }),
  });
  const data = await parseJsonOrThrow<{
    ok: true;
    count: number;
    delivery: import('../types/vigil').NotificationDeliveryStatus;
  }>(res, 'Could not disable browser push notifications');

  return data.delivery;
}

export async function sendTestPushNotification(): Promise<{
  sent: number;
  removed: number;
  delivery: import('../types/vigil').NotificationDeliveryStatus;
}> {
  const res = await fetch('/api/push/test', { method: 'POST' });
  return parseJsonOrThrow(res, 'Could not send test push notification');
}

export interface ParsedProfileDocumentResponse {
  documentType: 'cv' | 'transcript' | 'certificate' | 'other';
  summary: string;
  fields: Record<string, string>;
  awards: Array<{ title: string; issuer: string; year: string; note: string }>;
}

export async function parseProfileDocumentFile(
  file: File
): Promise<ParsedProfileDocumentResponse> {
  if (file.size > 8 * 1024 * 1024) {
    throw new Error(`${file.name} is larger than the 8 MB limit.`);
  }
  const lower = file.name.toLowerCase();
  const isText =
    file.type === 'text/plain' ||
    file.type === 'text/markdown' ||
    lower.endsWith('.txt') ||
    lower.endsWith('.md');

  const body = isText
    ? {
        filename: file.name,
        mimeType: file.type || 'text/plain',
        textContent: await file.text(),
      }
    : {
        filename: file.name,
        mimeType: file.type || 'application/pdf',
        contentBase64: await blobToBase64(file, file.name),
      };

  const res = await fetch('/api/profile/parse-document', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return parseJsonOrThrow<ParsedProfileDocumentResponse>(
    res,
    `Could not read ${file.name}`
  );
}

export async function aiWriteField(input: {
  state: VigilState;
  fieldLabel: string;
  fieldKey?: string;
  fieldType?: string;
  currentValue?: string;
  instruction?: string;
  toneOverride?: import('../types/vigil').WritingTone;
  opportunity?: {
    title?: string;
    provider?: string;
    category?: string;
    fit?: string[];
  };
}): Promise<string> {
  const res = await fetch('/api/ai/write', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'field',
      fieldLabel: input.fieldLabel,
      fieldKey: input.fieldKey,
      fieldType: input.fieldType,
      currentValue: input.currentValue,
      instruction: input.instruction,
      tone: input.toneOverride || input.state.writingTone || 'natural',
      styleNote: input.state.writingStyleNote || '',
      opportunity: input.opportunity,
      profile: input.state.p,
      extra: input.state.extra,
      essays: input.state.essays,
      awards: input.state.awards,
    }),
  });
  const data = await parseJsonOrThrow<{ text: string }>(res, 'Could not write text');
  return data.text;
}

export async function aiWriteLetter(input: {
  state: VigilState;
  opportunity: {
    title: string;
    provider: string;
    category?: string;
    amount?: string;
    deadline?: string;
    fit?: string[];
  };
  currentValue?: string;
  instruction?: string;
  toneOverride?: import('../types/vigil').WritingTone;
}): Promise<string> {
  const res = await fetch('/api/ai/write', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'letter',
      opportunity: input.opportunity,
      currentValue: input.currentValue,
      instruction: input.instruction,
      tone: input.toneOverride || input.state.writingTone || 'natural',
      styleNote: input.state.writingStyleNote || '',
      profile: input.state.p,
      extra: input.state.extra,
      essays: input.state.essays,
      awards: input.state.awards,
    }),
  });
  const data = await parseJsonOrThrow<{ text: string }>(res, 'Could not draft letter');
  return data.text;
}

export async function aiRewriteProfile(
  state: VigilState,
  instruction?: string
): Promise<{
  fields: Record<string, string>;
  extra: Array<{ id: string; l: string; v: string }>;
}> {
  const res = await fetch('/api/ai/write', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'profile',
      instruction,
      tone: state.writingTone || 'natural',
      styleNote: state.writingStyleNote || '',
      profile: state.p,
      extra: state.extra,
      essays: state.essays,
      awards: state.awards,
    }),
  });
  return parseJsonOrThrow(res, 'Could not rewrite profile');
}
