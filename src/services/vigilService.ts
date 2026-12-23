import type {
  ApplicationPack,
  DiscoveryRunLog,
  DiscoveryStatusResponse,
  Opportunity,
  VigilState,
} from '../types/vigil';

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
      enabled: state.done,
      cadence: state.cadence,
      time: state.time,
      minMatch: state.minMatch,
      kinds: state.kinds,
      level: state.level,
      dest: state.dest,
      q: state.q,
      sources: state.sources,
      profileSummary: {
        country: state.p.country || '',
        school: state.p.school || '',
        course: state.p.course || '',
        gpa: state.p.gpa || '',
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
      level: state.level,
      dest: state.dest,
      q: state.q,
      minMatch: state.minMatch,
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
      profile: state.p,
      extra: state.extra.map((x) => ({ l: x.l, v: x.v })),
      essays: state.essays.map((e) => ({ title: e.title, body: e.body })),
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
      docs: state.docs.map((d) => ({ l: d.l, n: d.n })),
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
        profile: state.p,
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
        answers: pack.answers || [],
        checklist: pack.checklist || [],
        documents: state.docs.map((d) => ({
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

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

export async function uploadDocumentFile(
  key: string,
  label: string,
  file: File
): Promise<UploadedDocumentResponse> {
  if (file.size > 8 * 1024 * 1024) {
    throw new Error(`${file.name} is larger than the 8 MB limit.`);
  }
  const contentBase64 = await fileToBase64(file);
  const res = await fetch('/api/documents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      key,
      label,
      filename: file.name,
      mimeType: file.type || 'application/octet-stream',
      contentBase64,
    }),
  });
  const data = await parseJsonOrThrow<{ document: UploadedDocumentResponse }>(
    res,
    `Could not upload ${file.name}`
  );
  return data.document;
}

export async function deleteServerDocument(serverId: string): Promise<void> {
  const res = await fetch(`/api/documents/${encodeURIComponent(serverId)}`, {
    method: 'DELETE',
  });
  await parseJsonOrThrow(res, 'Could not remove stored document');
}
