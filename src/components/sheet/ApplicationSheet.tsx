import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Loader2,
  Play,
  RotateCcw,
  ScanSearch,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { PREP_STEPS, PROFILE_FIELDS, WRITING_TONE_OPTIONS } from '../../constants/vigil';
import type {
  AutomationJobSummary,
  AutomationMode,
  DocumentRecord,
  Opportunity,
  RequirementField,
  VigilState,
  WritingTone,
} from '../../types/vigil';
import {
  daysUntil,
  formatHostname,
  getFieldChoices,
  getMatchingDocs,
  isSafeHttpsUrl,
  missingRequirements,
  resolveFieldValue,
  resolveProfileForItem,
  uid,
} from '../../utils/vigil';
import { aiWriteField, aiWriteLetter } from '../../services/vigilService';
import { AiWriteButton } from '../ui/AiWriteButton';
import { ClearableInput } from '../ui/ClearableInput';
import { CopyButton } from '../ui/CopyButton';
import { CustomSelect } from '../ui/CustomSelect';

type SheetTab = 'apply' | 'saved';

interface ApplicationSheetProps {
  item: Opportunity | null;
  state: VigilState;
  scheduledJob: AutomationJobSummary | null;
  githubDispatchConfigured: boolean;
  autoRunWhenReady: boolean;
  onToggleAutoRun: (enabled: boolean) => void;
  onRunAutomationNow: (item: Opportunity) => Promise<void>;
  onApproveAndSubmit: (item: Opportunity) => Promise<void>;
  onInspectForm: (item: Opportunity) => Promise<void>;
  onScanFieldsWithPlaywright: (
    item: Opportunity,
    answers?: Record<string, string>,
    files?: Record<string, File>
  ) => Promise<void>;
  onReopenDetails: (id: string) => void;
  onScheduleJob: (item: Opportunity, scheduledForIso: string, mode: AutomationMode) => Promise<void>;
  onCancelJob: (jobId: string) => Promise<void>;
  onDispatchJob: (jobId: string) => Promise<void>;
  onRetryJob?: (jobId: string, mode?: AutomationMode) => Promise<void>;
  onClose: () => void;
  onPrepare: (
    item: Opportunity,
    answers: Record<string, { label: string; value: string }>,
    files: DocumentRecord[],
    extra: { label: string; value: string } | null,
    saveToProfile: boolean,
    rawFiles?: Record<string, File>
  ) => void;
  onUpdateStatement: (id: string, value: string) => void;
  onUpdateFieldAnswer: (id: string, key: string, value: string) => void;
  onRegenerate: (id: string) => void;
  onCancelGenerate: (id: string) => void;
  onMarkSubmitted: (id: string) => void;
  onRestore: (id: string) => void;
  onRemove: (id: string) => void;
  onSelectFieldChoice: (id: string, key: string, value: string) => void;
  onSelectDocChoice: (id: string, reqKey: string, docId: string) => void;
  onNotify: (message: string) => void;
}

function getFieldPlaceholder(req: RequirementField): string {
  const hay = `${req.k} ${req.l}`.toLowerCase();
  if (req.t === 'url') {
    if (hay.includes('github')) return 'https://github.com/username';
    if (hay.includes('linkedin')) return 'https://linkedin.com/in/username';
    return 'https://';
  }
  if (req.t === 'email') return 'name@example.com';
  if (req.t === 'tel') return '+234 800 000 0000';
  if (req.t === 'number' && hay.includes('year')) return '2027';
  return '';
}

function toLocalDateTimeValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultScheduleDate(deadline?: string): Date {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  const d = deadline ? daysUntil(deadline) : null;
  if (d !== null && d >= 3) {
    const twoDaysBefore = new Date(deadline as string);
    twoDaysBefore.setDate(twoDaysBefore.getDate() - 2);
    twoDaysBefore.setHours(9, 0, 0, 0);
    if (twoDaysBefore.getTime() > Date.now() + 3600_000) return twoDaysBefore;
  }
  return tomorrow;
}

function formatElapsed(startIso: string | undefined, nowMs: number): string {
  if (!startIso) return '';
  const startMs = new Date(startIso).getTime();
  if (Number.isNaN(startMs)) return '';
  const totalSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

function formatShortTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ApplicationSheet({
  item,
  state,
  scheduledJob,
  githubDispatchConfigured,
  autoRunWhenReady,
  onToggleAutoRun,
  onRunAutomationNow,
  onApproveAndSubmit,
  onInspectForm,
  onScanFieldsWithPlaywright,
  onReopenDetails,
  onScheduleJob,
  onCancelJob,
  onDispatchJob,
  onRetryJob,
  onClose,
  onPrepare,
  onUpdateStatement,
  onUpdateFieldAnswer,
  onRegenerate,
  onCancelGenerate,
  onMarkSubmitted,
  onRestore,
  onRemove,
  onSelectFieldChoice,
  onSelectDocChoice,
  onNotify,
}: ApplicationSheetProps) {
  const [closing, setClosing] = useState(false);
  const [activeTab, setActiveTab] = useState<SheetTab>('apply');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, File>>({});
  const [extraLabel, setExtraLabel] = useState('');
  const [extraValue, setExtraValue] = useState('');
  const [saveToProfile, setSaveToProfile] = useState(true);
  const [scheduleInput, setScheduleInput] = useState('');
  const [scheduleMode, setScheduleMode] = useState<AutomationMode>('submit_approved');
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showDebug, setShowDebug] = useState(false);
  const [showVariants, setShowVariants] = useState(false);
  const [inspectBusy, setInspectBusy] = useState(false);
  const [customEntryKeys, setCustomEntryKeys] = useState<Record<string, boolean>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [aiBusyKey, setAiBusyKey] = useState<string | null>(null);
  const [showLetterBox, setShowLetterBox] = useState(false);
  const [letterTone, setLetterTone] = useState<WritingTone>(state.writingTone || 'natural');

  useEffect(() => {
    setAnswers({});
    setFiles({});
    setExtraLabel('');
    setExtraValue('');
    setSaveToProfile(true);
    setClosing(false);
    setScheduleBusy(false);
    setShowSchedule(false);
    setShowLog(false);
    setShowDebug(false);
    setShowVariants(false);
    setCustomEntryKeys({});
    setAiBusyKey(null);
    setShowLetterBox(false);
    setLetterTone(state.writingTone || 'natural');
    setActiveTab('apply');
  }, [item?.id, state.writingTone]);

  const handleAiFormField = async (req: RequirementField, currentValue: string) => {
    if (!item) return;
    setAiBusyKey(req.k);
    try {
      const text = await aiWriteField({
        state,
        fieldLabel: req.l,
        fieldKey: req.k,
        fieldType: req.t,
        currentValue,
        opportunity: {
          title: item.title,
          provider: item.provider,
          category: item.category,
          fit: item.fit,
        },
      });
      onUpdateFieldAnswer(item.id, req.k, text);
      onNotify(currentValue.trim() ? 'Answer rewritten.' : 'Answer drafted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not write answer.');
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleAiLetter = async (instruction?: string) => {
    if (!item) return;
    setShowLetterBox(true);
    setAiBusyKey('letter');
    try {
      const text = await aiWriteLetter({
        state,
        opportunity: {
          title: item.title,
          provider: item.provider,
          category: item.category,
          amount: item.amount,
          deadline: item.deadline,
          fit: item.fit,
        },
        currentValue: item.pack?.statement || '',
        instruction,
        toneOverride: letterTone,
      });
      onUpdateStatement(item.id, text);
      onNotify(item.pack?.statement?.trim() ? 'Letter rewritten.' : 'Letter drafted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not write letter.');
    } finally {
      setAiBusyKey(null);
    }
  };

  useEffect(() => {
    if (!item) return;
    setScheduleInput(
      scheduledJob && scheduledJob.status !== 'cancelled'
        ? toLocalDateTimeValue(new Date(scheduledJob.scheduledFor))
        : toLocalDateTimeValue(defaultScheduleDate(item.deadline))
    );
    setScheduleMode(scheduledJob?.mode || 'submit_approved');
  }, [item?.id, scheduledJob?.id, scheduledJob?.scheduledFor]);

  const isJobRunning = scheduledJob?.status === 'running';
  useEffect(() => {
    if (!isJobRunning) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isJobRunning]);

  useEffect(() => {
    if (!item) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [item]);

  if (!item) return null;

  const handleClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      setClosing(false);
      onClose();
    }, 170);
  };

  const handleCopyError = () => onNotify('Copy blocked. Select the text manually.');

  const missing = missingRequirements(state, item);
  const isReadyOrDone = item.st === 'ready' || item.st === 'done';
  const pack = item.pack || { statement: '', answers: [], checklist: [] };
  const resolvedProfile = resolveProfileForItem(state, item);
  const hasActiveJob = Boolean(scheduledJob && scheduledJob.status !== 'cancelled');
  const job = hasActiveJob ? scheduledJob : null;
  const status = job?.status;
  const days = daysUntil(item.deadline);

  // Merge scanned/discovered form fields cleanly
  const formFields: RequirementField[] = (() => {
    const byKey = new Map<string, RequirementField>();
    for (const req of item.req || []) byKey.set(req.k, req);
    for (const disc of job?.report?.discoveredFields || []) {
      const existing = byKey.get(disc.k);
      if (!existing) {
        byKey.set(disc.k, disc);
      } else if (
        (typeof disc.required === 'boolean' && existing.required !== disc.required) ||
        ((!existing.options || existing.options.length === 0) && disc.options?.length)
      ) {
        byKey.set(disc.k, {
          ...existing,
          ...(typeof disc.required === 'boolean' ? { required: disc.required } : {}),
          ...(disc.options?.length ? { options: disc.options } : {}),
        });
      }
    }
    return Array.from(byKey.values());
  })();
  const formMissingRequired = formFields.filter((req) => {
    if (req.required === false) return false;
    if (req.t === 'file') {
      return !files[req.k] && getMatchingDocs(state, req.k, req.l).length === 0;
    }
    return !(
      answers[req.k] ??
      resolveFieldValue(state, item, req.k, req.t, req.l).value
    ).trim();
  });
  const canPrepareApplication =
    item.formScanComplete === true && formMissingRequired.length === 0;
  const missingForSubmit = missingRequirements(state, { ...item, req: formFields });
  const canApproveSubmit =
    item.formScanComplete === true && missingForSubmit.length === 0;
  const updateAnswer = (key: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    onUpdateFieldAnswer(item.id, key, value);
  };

  // Saved multiple-choice variants
  const candidateKeys = Array.from(
    new Set([
      ...item.req.filter((r) => r.t !== 'file').map((r) => r.k),
      'email',
      'phone',
      'school',
      'course',
      'linkedin',
      'github',
      'portfolio',
    ])
  );
  const multiOptionFields = candidateKeys
    .map((key) => {
      const choices = getFieldChoices(state, key);
      if (choices.length < 2) return null;
      return {
        key,
        label:
          item.req.find((r) => r.k === key)?.l ||
          PROFILE_FIELDS.find((f) => f.key === key)?.label ||
          key,
        choices,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const multiDocReqs = item.req
    .filter((r) => r.t === 'file')
    .map((req) => {
      const docs = getMatchingDocs(state, req.k, req.l);
      return docs.length >= 2 ? { req, docs } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const totalVariants = multiOptionFields.length + multiDocReqs.length;

  const profileKeySet = new Set(PROFILE_FIELDS.map((f) => f.key));
  const savedPairs: [string, string][] = [
    ...PROFILE_FIELDS.map((f): [string, string] => [f.label, resolvedProfile[f.key] || '']),
    ...state.extra.map((x): [string, string] => [x.l, x.v]),
    ...Object.entries(item.ans || {})
      .filter(([k]) => !profileKeySet.has(k))
      .map(([k, v]): [string, string] => [item.req.find((r) => r.k === k)?.l || k, v]),
  ].filter((pair) => Boolean(pair[1]));

  const allCopyText = formFields
    .filter((req) => req.t !== 'file')
    .map((req) => {
      const val = resolveFieldValue(state, item, req.k, req.t, req.l).value;
      return val ? `${req.l}:\n${val}` : '';
    })
    .filter(Boolean)
    .join('\n\n');

  const handlePrepareSubmit = () => {
    if (!canPrepareApplication) {
      onNotify(
        item.formScanComplete !== true
          ? 'Scan the full application form before continuing.'
          : `Complete the ${formMissingRequired.length} required field${formMissingRequired.length === 1 ? '' : 's'} first.`
      );
      return;
    }
    const collectedAnswers: Record<string, { label: string; value: string }> = {};
    formFields.forEach((req) => {
      if (req.t !== 'file') {
        const val = (
          answers[req.k] ??
          resolveFieldValue(state, item, req.k, req.t, req.l).value
        ).trim();
        if (val) collectedAnswers[req.k] = { label: req.l, value: val };
      }
    });
    const collectedFiles: DocumentRecord[] = [];
    formFields.forEach((req) => {
      if (
        req.t === 'file' &&
        files[req.k] &&
        !getMatchingDocs(state, req.k, req.l).some(
          (doc) => doc.n === files[req.k].name && doc.sizeBytes === files[req.k].size
        )
      ) {
        collectedFiles.push({ id: uid(), k: req.k, l: req.l, n: files[req.k].name });
      }
    });
    const extra =
      extraLabel.trim() && extraValue.trim()
        ? { label: extraLabel.trim(), value: extraValue.trim() }
        : null;
    onPrepare(item, collectedAnswers, collectedFiles, extra, saveToProfile, files);
  };

  const handleDownloadPack = () => {
    const slug = (item.title || 'application')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    const exportPack = {
      version: 1,
      exportedAt: new Date().toISOString(),
      title: item.title,
      provider: item.provider,
      url: item.url,
      deadline: item.deadline,
      profile: Object.fromEntries(
        Object.entries(state.p).filter(([k]) => !/pass(word|code)?|secret|token|pin/i.test(k))
      ),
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
      fieldAnswers: Object.fromEntries(
        formFields
          .filter((req) => req.t !== 'file')
          .map((req) => [req.k, resolveFieldValue(state, item, req.k, req.t, req.l).value])
          .filter(([, val]) => Boolean(val))
      ),
      checklist: pack.checklist || [],
      documents: state.docs.map((d) => ({ label: d.l, filename: d.n })),
    };
    const blob = new Blob([JSON.stringify(exportPack, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vigil-${slug || 'pack'}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify('Autofill file downloaded');
  };

  const triggerScan = async () => {
    setInspectBusy(true);
    try {
      await onInspectForm(item);
    } finally {
      setInspectBusy(false);
    }
  };

  const triggerBrowserScan = async () => {
    setScheduleBusy(true);
    try {
      await onScanFieldsWithPlaywright(item, answers, files);
    } finally {
      setScheduleBusy(false);
    }
  };

  const triggerSubmit = async () => {
    if (!canApproveSubmit) {
      onNotify(
        item.formScanComplete !== true
          ? 'Scan the full application form before submitting.'
          : `Complete the ${missingForSubmit.length} required field${missingForSubmit.length === 1 ? '' : 's'} first.`
      );
      return;
    }
    setScheduleBusy(true);
    try {
      await onApproveAndSubmit(item);
    } finally {
      setScheduleBusy(false);
    }
  };

  const triggerDryRun = async () => {
    setScheduleBusy(true);
    try {
      await onRunAutomationNow(item);
    } finally {
      setScheduleBusy(false);
    }
  };

  const runLink = job?.report?.artifactRunUrl || job?.actionsUrl;
  const hasRunLink = Boolean(runLink && isSafeHttpsUrl(runLink));

  const renderVariantSection = () => {
    if (totalVariants === 0) return null;
    return (
      <div className="border-b border-[var(--bd)] py-[12px]">
        <button
          type="button"
          onClick={() => setShowVariants((v) => !v)}
          className="flex w-full cursor-pointer items-center justify-between border-0 bg-transparent p-0 text-left text-[13px] font-medium text-[var(--tx)]"
        >
          <span>Alternate saved values ({totalVariants})</span>
          {showVariants ? (
            <ChevronUp className="h-[15px] w-[15px] text-[var(--mu)]" />
          ) : (
            <ChevronDown className="h-[15px] w-[15px] text-[var(--mu)]" />
          )}
        </button>
        {showVariants && (
          <div className="mt-[12px] flex flex-col gap-[12px]">
            {multiOptionFields.map(({ key, label, choices }) => {
              const activeVal = item.ans?.[key]?.trim() || choices[0].value;
              const matched = choices.some((c) => c.value === activeVal) ? activeVal : choices[0].value;
              return (
                <div key={key}>
                  <label className="mb-[5px] block text-[12px] font-medium text-[var(--mu)]">
                    {label}
                  </label>
                  <CustomSelect
                    value={matched}
                    onChange={(val) => onSelectFieldChoice(item.id, key, String(val))}
                    ariaLabel={`Choose ${label}`}
                    options={choices.map((c) => ({ value: c.value, label: `${c.label} · ${c.value}` }))}
                  />
                </div>
              );
            })}
            {multiDocReqs.map(({ req, docs }) => {
              const activeDocId = item.docChoices?.[req.k] || docs[0].id;
              const matched = docs.some((d) => d.id === activeDocId) ? activeDocId : docs[0].id;
              return (
                <div key={`doc-${req.k}`}>
                  <label className="mb-[5px] block text-[12px] font-medium text-[var(--mu)]">
                    {req.l}
                  </label>
                  <CustomSelect
                    value={matched}
                    onChange={(val) => onSelectDocChoice(item.id, req.k, String(val))}
                    ariaLabel={`Choose ${req.l}`}
                    options={docs.map((d) => ({ value: d.id, label: `${d.l} (${d.n})` }))}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // Minimal flat status & result block (zero nested boxes)
  const renderRunStatus = () => {
    const progressLog = job?.progress?.log || [];
    const progressPct =
      status === 'completed' || status === 'ready_for_review' || status === 'action_needed'
        ? 100
        : status === 'running'
          ? Math.min(95, Math.max(12, ((job?.progress?.stepIndex || 1) / 5) * 100))
          : 0;
    const elapsed = status === 'running' ? formatElapsed(job?.dispatchedAt || job?.updatedAt, nowMs) : '';

    const statusIcon =
      status === 'running' ? (
        <Loader2 className="h-[15px] w-[15px] shrink-0 animate-spin text-[var(--pr)]" />
      ) : status === 'ready_for_review' || status === 'completed' ? (
        <CheckCircle2 className="h-[15px] w-[15px] shrink-0 text-[var(--pr)]" />
      ) : status === 'action_needed' ? (
        <AlertTriangle className="h-[15px] w-[15px] shrink-0 text-[var(--warn-tx)]" />
      ) : status === 'error' ? (
        <AlertCircle className="h-[15px] w-[15px] shrink-0 text-[var(--rd)]" />
      ) : status === 'scheduled' ? (
        <Clock className="h-[15px] w-[15px] shrink-0 text-[var(--mu)]" />
      ) : null;

    const statusTitle = !job
      ? 'Ready'
      : status === 'running'
        ? job.mode === 'submit_approved'
          ? 'Submitting…'
          : job.mode === 'scan_fields'
            ? 'Scanning full form…'
          : 'Filling form…'
        : status === 'completed' && job.report?.submitted
          ? 'Submitted'
          : status === 'ready_for_review'
            ? `Filled ${job.report?.filledCount || 0} fields`
            : status === 'action_needed'
              ? 'Needs review'
              : status === 'error'
                ? 'Run failed'
                : status === 'completed'
                  ? 'Submitted'
                  : `Scheduled · ${new Date(job.scheduledFor).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`;

    const summaryLine =
      status === 'running'
        ? job?.progress?.detail || 'Opening portal…'
        : job?.report?.summary || '';

    const filledDetails = job?.report?.filledFieldDetails || [];
    const filledNames = job?.report?.filledFields || [];
    const uploadedFiles = job?.report?.uploadedFiles || [];
    const missingRequired = job?.report?.missingRequiredFields || [];
    const manualItems = job?.report?.manualItems || [];
    const validationErrors = job?.report?.validationErrors || [];
    const skippedFields = job?.report?.skippedFields || [];
    const debugNotes = job?.report?.debugNotes || [];
    const hasDebugDetails =
      validationErrors.length > 0 ||
      skippedFields.length > 0 ||
      debugNotes.length > 0;
    const metaDebugParts: string[] = [];
    if (job?.report?.attempts && job.report.attempts > 0) {
      metaDebugParts.push(`Attempts: ${job.report.attempts}`);
    }
    if (job?.report?.submitStrategy) {
      metaDebugParts.push(`Strategy: ${job.report.submitStrategy.replace(/_/g, ' ')}`);
    }
    if (job?.report?.fallbackUsed) {
      metaDebugParts.push(`Fallback: ${job.report.fallbackUsed.replace(/_/g, ' ')}`);
    }

    return (
      <section className="border-b border-[var(--bd)] pb-[18px]">
        <div className="flex items-center justify-between gap-[12px]">
          <div className="flex min-w-0 items-center gap-[8px]">
            {statusIcon}
            <span className="text-[14px] font-semibold text-[var(--tx)]">{statusTitle}</span>
            {elapsed && (
              <span className="tabular-nums text-[12.5px] text-[var(--mu)]">{elapsed}</span>
            )}
          </div>
          {job?.report?.finalUrl && (
            <span className="max-w-[160px] truncate text-[12px] text-[var(--mu)]">
              {formatHostname(job.report.finalUrl)}
            </span>
          )}
        </div>

        {summaryLine && (
          <p className="m-0 mt-[6px] text-[13px] leading-[1.5] text-[var(--mu)] [overflow-wrap:anywhere]">
            {summaryLine}
          </p>
        )}

        {status === 'running' && (
          <div className="mt-[10px] h-[3px] w-full overflow-hidden rounded-full bg-[var(--bd)]">
            <div
              className="h-full rounded-full bg-[var(--pr)] transition-[width] duration-500 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        {status === 'completed' && job?.report?.submitted && job.report.confirmationText && (
          <p className="m-0 mt-[10px] text-[12.5px] leading-[1.45] text-[var(--pr)] [overflow-wrap:anywhere]">
            Receipt: {job.report.confirmationText}
          </p>
        )}

        {status === 'error' && job?.report?.error && (
          <p className="m-0 mt-[8px] text-[12.5px] leading-[1.45] text-[var(--rd)] [overflow-wrap:anywhere]">
            {job.report.error}
          </p>
        )}

        {validationErrors.length > 0 && (
          <div className="mt-[8px] flex flex-col gap-[3px] text-[12.5px] leading-[1.45] text-[var(--warn-tx)]">
            <span className="font-semibold">
              Form validation flagged {validationErrors.length} item{validationErrors.length === 1 ? '' : 's'}:
            </span>
            {validationErrors.slice(0, 4).map((errText, idx) => (
              <span key={`${errText}-${idx}`} className="[overflow-wrap:anywhere]">
                • {errText}
              </span>
            ))}
          </div>
        )}

        {metaDebugParts.length > 0 && (
          <p className="tabular-nums m-0 mt-[8px] text-[11.5px] text-[var(--mu)]">
            {metaDebugParts.join(' · ')}
          </p>
        )}

        {job?.report?.formDetected === false &&
          !job.report.requiresLogin &&
          !job.report.hasCaptcha &&
          job.report.portalOpen !== false &&
          job.mode !== 'preflight_check' && (
            <p className="m-0 mt-[8px] text-[12.5px] leading-[1.45] text-[var(--warn-tx)]">
              No application form detected on this link. Paste the direct form URL to apply.
            </p>
          )}

        {/* Quiet secondary action links row */}
        {item.st === 'ready' && (
          <div className="mt-[14px] flex flex-wrap items-center gap-x-[14px] gap-y-[8px]">
            {status === 'scheduled' && (
              <button
                type="button"
                disabled={scheduleBusy}
                onClick={async () => {
                  setScheduleBusy(true);
                  try {
                    await onDispatchJob(job!.id);
                  } finally {
                    setScheduleBusy(false);
                  }
                }}
                className="vigil-press inline-flex h-[34px] cursor-pointer items-center gap-[5px] rounded-[8px] border border-[var(--bd)] bg-[var(--s)] px-[11px] text-[12.5px] font-medium text-[var(--tx)] hover:border-[var(--bd-strong)] disabled:opacity-50"
              >
                <Play className="h-[11.5px] w-[11.5px]" />
                {githubDispatchConfigured ? 'Run now' : 'Queue'}
              </button>
            )}

            {status !== 'running' && (
              <button
                type="button"
                disabled={scheduleBusy}
                onClick={triggerDryRun}
                className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--mu)] hover:text-[var(--tx)] disabled:opacity-50"
              >
                {status === 'error' ? 'Dry run retry' : 'Dry run'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowSchedule((v) => !v)}
              className={`cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium ${
                showSchedule ? 'text-[var(--pr)]' : 'text-[var(--mu)] hover:text-[var(--tx)]'
              }`}
            >
              Schedule
            </button>

            {hasRunLink && (
              <a
                href={runLink!}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-[2px] text-[12.5px] font-medium text-[var(--mu)] no-underline hover:text-[var(--tx)]"
              >
                {status === 'ready_for_review' || status === 'action_needed'
                  ? 'Screenshot'
                  : 'Run log'}
                <ArrowUpRight className="h-[12px] w-[12px]" />
              </a>
            )}

            {job && (status === 'error' || status === 'action_needed') && onRetryJob && (
              <button
                type="button"
                disabled={scheduleBusy}
                onClick={async () => {
                  setScheduleBusy(true);
                  try {
                    await onRetryJob(job.id, job.mode);
                  } finally {
                    setScheduleBusy(false);
                  }
                }}
                className="vigil-press inline-flex h-[32px] cursor-pointer items-center gap-[5px] rounded-full border border-[var(--pr)]/40 bg-[var(--pl)] px-[12px] text-[12px] font-semibold text-[var(--pr)] hover:opacity-90 disabled:opacity-50"
              >
                <RotateCcw className="h-[11px] w-[11px]" />
                Retry
              </button>
            )}

            {progressLog.length > 0 && (
              <button
                type="button"
                onClick={() => setShowLog((v) => !v)}
                className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--mu)] hover:text-[var(--tx)]"
              >
                {showLog ? 'Hide log' : `Activity (${progressLog.length})`}
              </button>
            )}

            {hasDebugDetails && (
              <button
                type="button"
                onClick={() => setShowDebug((v) => !v)}
                className={`cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium ${
                  showDebug ? 'text-[var(--pr)]' : 'text-[var(--mu)] hover:text-[var(--tx)]'
                }`}
              >
                {showDebug ? 'Hide debug' : 'Debug'}
              </button>
            )}

            {job && status !== 'completed' && (
              <button
                type="button"
                disabled={scheduleBusy}
                onClick={async () => {
                  setScheduleBusy(true);
                  try {
                    await onCancelJob(job.id);
                  } finally {
                    setScheduleBusy(false);
                  }
                }}
                className="ml-auto cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--mu)] hover:text-[var(--rd)] disabled:opacity-50"
              >
                Cancel
              </button>
            )}
          </div>
        )}

        {/* Inline Schedule Drawer */}
        {showSchedule && item.st === 'ready' && (
          <div className="mt-[14px] flex flex-col gap-[12px] border-t border-[var(--bd)] pt-[14px]">
            <input
              type="datetime-local"
              value={scheduleInput}
              onChange={(e) => setScheduleInput(e.target.value)}
              aria-label="Schedule date and time"
              className="vigil-input"
            />
            <div className="grid grid-cols-3 gap-[4px] rounded-[8px] bg-[var(--s2)] p-[3px]">
              {(
                [
                  ['submit_approved', 'Submit'],
                  ['fill_and_review', 'Dry run'],
                  ['scan_fields', 'Scan'],
                ] as const
              ).map(([modeKey, label]) => (
                <button
                  key={modeKey}
                  type="button"
                  onClick={() => setScheduleMode(modeKey)}
                  className={`h-[30px] cursor-pointer rounded-[6px] border-0 text-[12px] font-medium transition-colors ${
                    scheduleMode === modeKey
                      ? 'bg-[var(--s)] text-[var(--tx)] shadow-xs'
                      : 'bg-transparent text-[var(--mu)] hover:text-[var(--tx)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {scheduleMode === 'submit_approved' && !canApproveSubmit && (
              <p className="m-0 text-[12px] text-[var(--warn-tx)]">
                Scan the full form and complete required fields before scheduling submission.
              </p>
            )}
            <label className="flex cursor-pointer items-center justify-between gap-[10px] text-[12.5px] text-[var(--mu)]">
              <span>Auto-run when draft finishes</span>
              <input
                type="checkbox"
                checked={autoRunWhenReady}
                onChange={(e) => onToggleAutoRun(e.target.checked)}
                className="h-[16px] w-[16px] cursor-pointer accent-[var(--pr)]"
              />
            </label>
            <button
              type="button"
              disabled={
                scheduleBusy ||
                !scheduleInput ||
                (scheduleMode === 'submit_approved' && !canApproveSubmit)
              }
              onClick={async () => {
                const parsed = new Date(scheduleInput);
                if (Number.isNaN(parsed.getTime())) {
                  onNotify('Pick a valid date and time.');
                  return;
                }
                setScheduleBusy(true);
                try {
                  await onScheduleJob(item, parsed.toISOString(), scheduleMode);
                  setShowSchedule(false);
                } finally {
                  setScheduleBusy(false);
                }
              }}
              className="vigil-press inline-flex h-[38px] w-full cursor-pointer items-center justify-center gap-[6px] rounded-[8px] border-0 bg-[var(--tx)] text-[13px] font-semibold text-[var(--s)] hover:opacity-90 disabled:opacity-50"
            >
              <CalendarClock className="h-[14px] w-[14px]" />
              {scheduleBusy ? 'Saving…' : 'Save schedule'}
            </button>
          </div>
        )}

        {/* Collapsible Activity Log */}
        {showLog && progressLog.length > 0 && (
          <div className="mt-[12px] flex flex-col divide-y divide-[var(--bd)]/70 border-t border-[var(--bd)] pt-[8px]">
            {progressLog.map((entry, idx) => (
              <div
                key={`${entry.at}-${idx}`}
                className="flex items-baseline justify-between gap-[10px] py-[6px] text-[12px]"
              >
                <span className="min-w-0 flex-1 text-[var(--tx)] [overflow-wrap:anywhere]">
                  {entry.message}
                </span>
                <span className="tabular-nums shrink-0 text-[11px] text-[var(--mu)]">
                  {formatShortTime(entry.at)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Collapsible Debug Diagnostics */}
        {showDebug && hasDebugDetails && (
          <div className="mt-[12px] flex flex-col gap-[10px] border-t border-[var(--bd)] pt-[10px] text-[12px] leading-[1.45]">
            {validationErrors.length > 0 && (
              <div>
                <div className="mb-[3px] font-semibold text-[var(--warn-tx)]">Validation errors</div>
                <div className="flex flex-col gap-[2px] text-[var(--tx)]">
                  {validationErrors.map((msg, idx) => (
                    <span key={`ve-${idx}`} className="[overflow-wrap:anywhere]">• {msg}</span>
                  ))}
                </div>
              </div>
            )}
            {skippedFields.length > 0 && (
              <div>
                <div className="mb-[3px] font-semibold text-[var(--mu)]">Skipped fields</div>
                <div className="flex flex-col gap-[2px] text-[var(--tx)]">
                  {skippedFields.map((msg, idx) => (
                    <span key={`sf-${idx}`} className="[overflow-wrap:anywhere]">• {msg}</span>
                  ))}
                </div>
              </div>
            )}
            {debugNotes.length > 0 && (
              <div>
                <div className="mb-[3px] font-semibold text-[var(--mu)]">Runner notes</div>
                <div className="flex flex-col gap-[2px] text-[var(--mu)]">
                  {debugNotes.map((msg, idx) => (
                    <span key={`dn-${idx}`} className="[overflow-wrap:anywhere]">• {msg}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Exact Proof: Filled Fields (flat hairline key-value rows) */}
        {(filledDetails.length > 0 || filledNames.length > 0) && (
          <div className="mt-[14px] border-t border-[var(--bd)] pt-[12px]">
            <div className="tabular-nums mb-[6px] text-[12px] font-medium text-[var(--mu)]">
              Filled ({filledDetails.length > 0 ? filledDetails.length : filledNames.length})
            </div>
            {filledDetails.length > 0 ? (
              <div className="flex flex-col divide-y divide-[var(--bd)]/70">
                {filledDetails.map((entry, idx) => (
                  <div
                    key={`${entry.label}-${idx}`}
                    className="grid grid-cols-[minmax(100px,38%)_1fr] gap-[10px] py-[6px] text-[12.5px] leading-[1.4]"
                  >
                    <span className="text-[var(--mu)] [overflow-wrap:anywhere]">{entry.label}</span>
                    <span className="text-[var(--tx)] [overflow-wrap:anywhere]">{entry.value}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="m-0 text-[12.5px] leading-[1.5] text-[var(--tx)]">
                {filledNames.join(', ')}
              </p>
            )}
          </div>
        )}

        {uploadedFiles.length > 0 && (
          <div className="mt-[12px] border-t border-[var(--bd)] pt-[10px] text-[12.5px] text-[var(--tx)]">
            <span className="mr-[6px] font-medium text-[var(--mu)]">Attached:</span>
            {uploadedFiles.join(', ')}
          </div>
        )}

        {missingRequired.length > 0 && (
          <div className="mt-[12px] flex items-center justify-between gap-[10px] border-t border-[var(--bd)] pt-[10px] text-[12.5px]">
            <span className="text-[var(--warn-tx)]">
              Missing: {missingRequired.map((f) => f.l).slice(0, 3).join(', ')}
            </span>
            <button
              type="button"
              onClick={() => onReopenDetails(item.id)}
              className="shrink-0 cursor-pointer border-0 bg-transparent p-0 font-medium text-[var(--pr)] hover:underline"
            >
              Fill
            </button>
          </div>
        )}

        {manualItems.length > 0 && (
          <ul className="m-0 mt-[10px] list-none border-t border-[var(--bd)] p-0 pt-[10px] text-[12.5px] leading-[1.48] text-[var(--mu)]">
            {manualItems.slice(0, 4).map((note, idx) => (
              <li key={`${note}-${idx}`} className="py-[2px] [overflow-wrap:anywhere]">
                {note}
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  };

  const renderBody = () => {
    // Missing details / pre-draft state
    if (item.st === 'need' || item.st === 'new') {
      return (
        <div className="flex flex-col gap-[18px]">
          {isSafeHttpsUrl(item.url) && (
            <div className="flex items-center justify-between gap-[12px] border-b border-[var(--bd)] pb-[14px]">
              <span className="text-[13px] text-[var(--mu)]">
                {formFields.length > 0
                  ? `${formFields.length} fields detected${item.formScanComplete ? ' · full scan complete' : ' · full scan needed'}`
                  : item.formNotice || 'Scan portal to load form fields'}
              </span>
              <div className="flex shrink-0 items-center gap-[8px]">
                <button
                  type="button"
                  disabled={inspectBusy}
                  onClick={triggerScan}
                  className="vigil-press inline-flex h-[32px] cursor-pointer items-center gap-[5px] rounded-[8px] border border-[var(--bd)] bg-[var(--s)] px-[10px] text-[12px] font-medium text-[var(--tx)] hover:border-[var(--bd-strong)] disabled:opacity-50"
                >
                  {inspectBusy ? (
                    <Loader2 className="h-[12px] w-[12px] animate-spin text-[var(--pr)]" />
                  ) : (
                    <ScanSearch className="h-[12px] w-[12px] text-[var(--pr)]" />
                  )}
                  Scan
                </button>
                {(item.formScanStatus === 'js_challenge' ||
                  item.formScanStatus === 'needs_browser_scan' ||
                  item.formScanComplete !== true ||
                  formFields.length === 0) && (
                  <button
                    type="button"
                    disabled={scheduleBusy}
                    onClick={triggerBrowserScan}
                    className="vigil-press inline-flex h-[32px] cursor-pointer items-center gap-[4px] rounded-[8px] border-0 bg-[var(--pl)] px-[10px] text-[12px] font-medium text-[var(--pr)] disabled:opacity-50"
                  >
                    <Play className="h-[11px] w-[11px]" />
                    Browser
                  </button>
                )}
              </div>
            </div>
          )}

          {formFields.length > 0 ? (
            <div className="flex flex-col gap-[16px]">
              {formFields.map((req) => {
                const selectedFile = files[req.k];
                const savedDocs = req.t === 'file' ? getMatchingDocs(state, req.k, req.l) : [];
                const savedChoices = req.t !== 'file' ? getFieldChoices(state, req.k) : [];
                const resolvedValue = resolveFieldValue(state, item, req.k, req.t, req.l).value;
                const currentValue = answers[req.k] ?? resolvedValue;
                const useCustom =
                  Boolean(customEntryKeys[req.k]) ||
                  Boolean(currentValue && !savedChoices.some((choice) => choice.value === currentValue));
                const inputType =
                  req.t === 'url' || req.t === 'email' || req.t === 'tel' || req.t === 'number' || req.t === 'date'
                    ? req.t
                    : 'text';

                return (
                  <div key={req.k}>
                    <label className="mb-[6px] block text-[13px] font-medium text-[var(--tx)] [overflow-wrap:anywhere]">
                      {req.l}
                      {req.required && <span className="ml-[3px] text-[var(--rd)]">*</span>}
                    </label>
                    {req.t === 'file' ? (
                      <div className="flex flex-col gap-[8px]">
                        {savedDocs.length > 0 && (
                          <CustomSelect
                            value={useCustom ? '__upload__' : item.docChoices?.[req.k] || savedDocs[0].id}
                            onChange={(val) => {
                              const str = String(val);
                              if (str === '__upload__') {
                                setCustomEntryKeys((p) => ({ ...p, [req.k]: true }));
                              } else {
                                setCustomEntryKeys((p) => ({ ...p, [req.k]: false }));
                                onSelectDocChoice(item.id, req.k, str);
                              }
                            }}
                            ariaLabel={req.l}
                            options={[
                              ...savedDocs.map((d) => ({ value: d.id, label: `${d.l} (${d.n})` })),
                              { value: '__upload__', label: 'Upload new file…' },
                            ]}
                          />
                        )}
                        {(savedDocs.length === 0 || useCustom) && (
                          <>
                            <input
                              type="file"
                              accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) setFiles((p) => ({ ...p, [req.k]: file }));
                              }}
                              className="vigil-input"
                            />
                            {selectedFile && (
                              <div className="flex items-center justify-between text-[12px] text-[var(--pr)]">
                                <span className="truncate">{selectedFile.name}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setFiles((p) => {
                                      const next = { ...p };
                                      delete next[req.k];
                                      return next;
                                    })
                                  }
                                  className="cursor-pointer border-0 bg-transparent p-0 text-[var(--mu)] hover:text-[var(--rd)]"
                                >
                                  Remove
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    ) : req.t === 'select' && req.options?.length ? (
                      <CustomSelect
                        value={currentValue}
                        onChange={(val) => updateAnswer(req.k, String(val))}
                        placeholder="Select…"
                        ariaLabel={req.l}
                        options={req.options.map((opt) => ({ value: opt, label: opt }))}
                      />
                    ) : savedChoices.length > 0 ? (
                      <div className="flex flex-col gap-[8px]">
                        <CustomSelect
                          value={useCustom ? '__custom__' : currentValue || savedChoices[0].value}
                          onChange={(val) => {
                            const str = String(val);
                            if (str === '__custom__') {
                              setCustomEntryKeys((p) => ({ ...p, [req.k]: true }));
                            } else {
                              setCustomEntryKeys((p) => ({ ...p, [req.k]: false }));
                              updateAnswer(req.k, str);
                            }
                          }}
                          ariaLabel={req.l}
                          options={[
                            ...savedChoices.map((c) => ({ value: c.value, label: `${c.label} · ${c.value}` })),
                            { value: '__custom__', label: 'Enter another value…' },
                          ]}
                        />
                        {useCustom && (
                          <ClearableInput
                            type={inputType}
                            multiline={req.t === 'textarea'}
                            placeholder={getFieldPlaceholder(req)}
                            ariaLabel={req.l}
                            value={currentValue}
                            onChange={(val) => updateAnswer(req.k, val)}
                          />
                        )}
                      </div>
                    ) : (
                      <ClearableInput
                        type={inputType}
                        multiline={req.t === 'textarea'}
                        placeholder={getFieldPlaceholder(req)}
                        ariaLabel={req.l}
                        value={currentValue}
                        onChange={(val) => updateAnswer(req.k, val)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="m-0 text-[13.5px] text-[var(--mu)]">
              {item.formScanComplete
                ? 'The full form was scanned. No fields were detected; review the application portal before continuing.'
                : 'Scan the full application form to load its fields and enable Continue.'}
            </p>
          )}

          {formFields.length > 0 && !canPrepareApplication && (
            <p className="m-0 text-[12.5px] text-[var(--warn-tx)]">
              {item.formScanComplete !== true
                ? 'Continue unlocks after the full form has been scanned.'
                : `${formMissingRequired.length} required field${formMissingRequired.length === 1 ? '' : 's'} still need an answer or attachment.`}
            </p>
          )}

          {renderVariantSection()}

          <details className="group">
            <summary className="cursor-pointer text-[13px] font-medium text-[var(--mu)] hover:text-[var(--tx)]">
              + Add field
            </summary>
            <div className="mt-[10px] grid grid-cols-1 gap-[8px] sm:grid-cols-2">
              <ClearableInput value={extraLabel} onChange={setExtraLabel} placeholder="Label" />
              <ClearableInput value={extraValue} onChange={setExtraValue} placeholder="Value" />
            </div>
          </details>

          <label className="flex cursor-pointer items-center gap-[9px] text-[13px] text-[var(--mu)]">
            <input
              type="checkbox"
              checked={saveToProfile}
              onChange={(e) => setSaveToProfile(e.target.checked)}
              className="h-[16px] w-[16px] cursor-pointer accent-[var(--pr)]"
            />
            <span>Save to profile</span>
          </label>
        </div>
      );
    }

    // Preparing / drafting state
    if (item.st === 'busy') {
      const currentStep = item.stp ?? 0;
      return (
        <div className="flex flex-col divide-y divide-[var(--bd)]/70 py-[6px]">
          {PREP_STEPS.map((label, idx) => {
            const isDone = idx < currentStep;
            const isCurrent = idx === currentStep;
            return (
              <div
                key={label}
                className={`flex items-center gap-[12px] py-[13px] text-[14px] ${
                  isDone || isCurrent ? 'font-medium text-[var(--tx)]' : 'text-[var(--mu)]'
                }`}
              >
                {isDone ? (
                  <Check className="h-[15px] w-[15px] shrink-0 text-[var(--pr)]" strokeWidth={2.5} />
                ) : isCurrent ? (
                  <Loader2 className="h-[15px] w-[15px] shrink-0 animate-spin text-[var(--pr)]" />
                ) : (
                  <span className="h-[15px] w-[15px] shrink-0 rounded-full border border-[var(--bd-strong)]" />
                )}
                <span>{label}</span>
              </div>
            );
          })}
        </div>
      );
    }

    // Ready / Done state
    if (isReadyOrDone) {
      if (activeTab === 'apply') {
        return (
          <div className="flex flex-col gap-[20px]">
            {renderRunStatus()}

            {renderVariantSection()}

            <section>
              <div className="mb-[14px] flex items-center justify-between gap-[10px]">
                <h3 className="m-0 text-[13px] font-semibold text-[var(--tx)]">
                  Form fields
                  {formFields.length > 0 && (
                    <span className="tabular-nums ml-[6px] font-normal text-[var(--mu)]">
                      {formFields.length}
                    </span>
                  )}
                </h3>
                <div className="flex items-center gap-[12px]">
                  {isSafeHttpsUrl(item.url) && (
                    <button
                      type="button"
                      disabled={inspectBusy}
                      onClick={triggerScan}
                      className="inline-flex cursor-pointer items-center gap-[4px] border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--mu)] hover:text-[var(--tx)] disabled:opacity-50"
                    >
                      {inspectBusy ? (
                        <Loader2 className="h-[12px] w-[12px] animate-spin text-[var(--pr)]" />
                      ) : (
                        <ScanSearch className="h-[12px] w-[12px]" />
                      )}
                      Rescan
                    </button>
                  )}
                  {isSafeHttpsUrl(item.url) && item.formScanComplete !== true && (
                    <button
                      type="button"
                      disabled={scheduleBusy}
                      onClick={triggerBrowserScan}
                      className="inline-flex cursor-pointer items-center gap-[4px] border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--pr)] hover:underline disabled:opacity-50"
                    >
                      <Play className="h-[12px] w-[12px]" />
                      Scan all steps
                    </button>
                  )}
                  {formFields.some((r) => r.t !== 'file') && (
                    <button
                      type="button"
                      onClick={() => onRegenerate(item.id)}
                      className="inline-flex cursor-pointer items-center gap-[4px] border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--mu)] hover:text-[var(--tx)]"
                    >
                      <RotateCcw className="h-[12px] w-[12px]" />
                      Redraft
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={aiBusyKey === 'letter'}
                    onClick={() => {
                      if (showLetterBox) {
                        setShowLetterBox(false);
                      } else if (pack.statement?.trim()) {
                        setShowLetterBox(true);
                      } else {
                        void handleAiLetter();
                      }
                    }}
                    className={`inline-flex cursor-pointer items-center gap-[4px] border-0 bg-transparent p-0 text-[12.5px] font-medium disabled:opacity-55 ${
                      showLetterBox ? 'text-[var(--pr)]' : 'text-[var(--mu)] hover:text-[var(--tx)]'
                    }`}
                  >
                    {aiBusyKey === 'letter' ? (
                      <Loader2 className="h-[12px] w-[12px] animate-spin text-[var(--pr)]" />
                    ) : (
                      <Sparkles className="h-[12px] w-[12px]" />
                    )}
                    Letter
                  </button>
                </div>
              </div>

              {showLetterBox && (
                <div className="anim-panel-in mb-[16px] border-y border-[var(--bd)] py-[14px]">
                  <div className="mb-[8px] flex items-center justify-between gap-[8px]">
                    <span className="text-[12.5px] font-medium text-[var(--tx)]">
                      Cover / motivation letter
                    </span>
                    <div className="flex shrink-0 items-center gap-[8px]">
                      <AiWriteButton
                        hasValue={Boolean(pack.statement?.trim())}
                        busy={aiBusyKey === 'letter'}
                        onClick={() => void handleAiLetter()}
                      />
                      {pack.statement?.trim() && (
                        <>
                          <button
                            type="button"
                            disabled={aiBusyKey === 'letter'}
                            onClick={() => void handleAiLetter('Make this tighter and shorter, around 150 words.')}
                            className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-medium text-[var(--mu)] hover:text-[var(--pr)] disabled:opacity-50"
                          >
                            Shorter
                          </button>
                          <CopyButton value={pack.statement} onError={handleCopyError} />
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowLetterBox(false)}
                        className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-medium text-[var(--mu)] hover:text-[var(--tx)]"
                      >
                        Hide
                      </button>
                    </div>
                  </div>
                  <div className="no-scrollbar mb-[10px] flex gap-[6px] overflow-x-auto pb-[2px]">
                    {WRITING_TONE_OPTIONS.map((opt) => {
                      const active = letterTone === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setLetterTone(opt.key)}
                          title={opt.description}
                          className={`min-h-[28px] shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-[10px] text-[11.5px] font-medium transition-colors ${
                            active
                              ? 'border-[var(--pr)]/40 bg-[var(--pl)] font-semibold text-[var(--pr)]'
                              : 'border-[var(--bd)] bg-[var(--s)] text-[var(--mu)] hover:text-[var(--tx)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <ClearableInput
                    multiline
                    minHeight={160}
                    value={pack.statement || ''}
                    placeholder="Drafting your tailored letter…"
                    ariaLabel="Cover letter"
                    onChange={(val) => onUpdateStatement(item.id, val)}
                  />
                </div>
              )}

              {formFields.length === 0 ? (
                <div className="flex items-center justify-between gap-[12px] border-y border-[var(--bd)] py-[16px]">
                  <span className="text-[13px] text-[var(--mu)]">No fields scanned yet.</span>
                  {isSafeHttpsUrl(item.url) && (
                    <button
                      type="button"
                      disabled={scheduleBusy}
                      onClick={triggerBrowserScan}
                      className="vigil-press inline-flex h-[32px] shrink-0 cursor-pointer items-center gap-[5px] rounded-[8px] border border-[var(--bd)] bg-[var(--s)] px-[11px] text-[12.5px] font-medium text-[var(--tx)] hover:border-[var(--bd-strong)] disabled:opacity-50"
                    >
                      <Play className="h-[11px] w-[11px]" />
                      Browser scan
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-[16px]">
                  {formFields.map((req) => {
                    const resolved = resolveFieldValue(state, item, req.k, req.t, req.l);
                    const matchingDocs = req.t === 'file' ? getMatchingDocs(state, req.k, req.l) : [];
                    const isLong = req.t === 'textarea' || (resolved.value && resolved.value.length > 90);
                    const inputType =
                      req.t === 'url' || req.t === 'email' || req.t === 'tel' || req.t === 'number' || req.t === 'date'
                        ? req.t
                        : 'text';

                    return (
                      <div key={req.k}>
                        <div className="mb-[5px] flex items-center justify-between gap-[8px]">
                          <label className="min-w-0 text-[12.5px] font-medium text-[var(--mu)] [overflow-wrap:anywhere]">
                            {req.l}
                            {req.required && <span className="ml-[3px] text-[var(--rd)]">*</span>}
                          </label>
                          <div className="flex shrink-0 items-center gap-[6px]">
                            {(req.t === 'textarea' ||
                              (req.t === 'text' &&
                                !/\b(full[\s_-]?name|first[\s_-]?name|last[\s_-]?name|surname|middle[\s_-]?name|city|state|country|nationality|zip|postal|gpa|grade|grad|year|date|school|university|student[\s_-]?id|passport|phone)\b/i.test(
                                  `${req.k} ${req.l}`
                                ) &&
                                req.k !== 'name')) && (
                              <AiWriteButton
                                hasValue={Boolean(resolved.value)}
                                busy={aiBusyKey === req.k}
                                disabled={aiBusyKey !== null && aiBusyKey !== req.k}
                                onClick={() => void handleAiFormField(req, resolved.value)}
                              />
                            )}
                            {req.t !== 'file' && resolved.value && (
                              <CopyButton value={resolved.value} onError={handleCopyError} />
                            )}
                          </div>
                        </div>

                        {req.t === 'file' ? (
                          matchingDocs.length > 1 ? (
                            <CustomSelect
                              value={item.docChoices?.[req.k] || matchingDocs[0].id}
                              onChange={(val) => onSelectDocChoice(item.id, req.k, String(val))}
                              ariaLabel={req.l}
                              options={matchingDocs.map((d) => ({ value: d.id, label: `${d.l} (${d.n})` }))}
                            />
                          ) : resolved.value ? (
                            <div className="flex items-center gap-[7px] rounded-[10px] border border-[var(--bd)] bg-[var(--s)] px-[12px] py-[10px] text-[13.5px] text-[var(--tx)]">
                              <Check className="h-[14px] w-[14px] shrink-0 text-[var(--pr)]" strokeWidth={2.4} />
                              <span className="truncate">{resolved.value}</span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onReopenDetails(item.id)}
                              className="vigil-press flex h-[42px] w-full cursor-pointer items-center justify-between rounded-[10px] border border-dashed border-[var(--bd-strong)] bg-transparent px-[12px] text-[13px] font-medium text-[var(--warn-tx)] hover:border-[var(--pr)]"
                            >
                              <span>Upload file</span>
                              <ArrowUpRight className="h-[14px] w-[14px]" />
                            </button>
                          )
                        ) : req.t === 'select' && req.options?.length ? (
                          <CustomSelect
                            value={resolved.value}
                            onChange={(val) => onUpdateFieldAnswer(item.id, req.k, String(val))}
                            placeholder="Select…"
                            ariaLabel={req.l}
                            options={req.options.map((opt) => ({ value: opt, label: opt }))}
                          />
                        ) : (
                          <ClearableInput
                            type={inputType}
                            multiline={Boolean(isLong)}
                            minHeight={isLong ? 84 : undefined}
                            value={resolved.value}
                            placeholder={getFieldPlaceholder(req) || 'Enter value'}
                            ariaLabel={req.l}
                            onChange={(val) => onUpdateFieldAnswer(item.id, req.k, val)}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {(pack.checklist || []).length > 0 && (
              <section className="border-t border-[var(--bd)] pt-[16px]">
                <div className="mb-[8px] text-[12px] font-medium text-[var(--mu)]">Attachments</div>
                <ul className="m-0 flex list-none flex-col gap-[6px] p-0 text-[13px] text-[var(--tx)]">
                  {pack.checklist.map((doc, idx) => (
                    <li key={`${doc}-${idx}`} className="flex items-start gap-[8px]">
                      <Check className="mt-[3px] h-[13px] w-[13px] shrink-0 text-[var(--pr)]" />
                      <span>{doc}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        );
      }

      // Saved details tab
      return (
        <div className="flex flex-col gap-[16px]">
          {renderVariantSection()}
          <div className="flex flex-col divide-y divide-[var(--bd)]">
            {savedPairs.map(([label, val], idx) => (
              <div key={`${label}-${idx}`} className="py-[12px] first:pt-0">
                <div className="mb-[3px] flex items-center justify-between gap-[10px]">
                  <span className="text-[12px] font-medium text-[var(--mu)]">{label}</span>
                  <CopyButton value={val} onError={handleCopyError} />
                </div>
                <div className="whitespace-pre-wrap text-[14px] leading-[1.5] text-[var(--tx)] [overflow-wrap:anywhere]">
                  {val}
                </div>
              </div>
            ))}
          </div>

          {pack.statement && (
            <details className="border-t border-[var(--bd)] pt-[14px]">
              <summary className="cursor-pointer text-[13px] font-medium text-[var(--mu)] hover:text-[var(--tx)]">
                Statement draft
              </summary>
              <div className="mt-[10px]">
                <ClearableInput
                  multiline
                  minHeight={130}
                  value={pack.statement}
                  onChange={(val) => onUpdateStatement(item.id, val)}
                  ariaLabel="Statement draft"
                />
              </div>
            </details>
          )}

          <div className="flex flex-col gap-[8px] pt-[4px]">
            {allCopyText && (
              <CopyButton
                value={allCopyText}
                onError={handleCopyError}
                label="Copy all answers"
                copiedLabel="Copied"
                className="vigil-press h-[40px] w-full cursor-pointer rounded-full border border-[var(--bd)] bg-[var(--s2)] text-[13px] font-semibold text-[var(--tx)] hover:border-[var(--bd-strong)]"
              />
            )}
            <button
              type="button"
              onClick={handleDownloadPack}
              className="vigil-press inline-flex h-[40px] w-full cursor-pointer items-center justify-center gap-[6px] rounded-full border border-[var(--bd)] bg-transparent text-[13px] font-medium text-[var(--mu)] hover:text-[var(--tx)]"
            >
              <Download className="h-[14px] w-[14px]" />
              Export JSON
            </button>
          </div>
        </div>
      );
    }

    return (
      <p className="m-0 py-[12px] text-[14px] text-[var(--mu)]">
        Skipped. Restore it anytime to apply.
      </p>
    );
  };

  const renderFooter = () => {
    if (item.st === 'busy') {
      return (
        <button
          type="button"
          onClick={() => onCancelGenerate(item.id)}
          className="vigil-press h-[42px] w-full cursor-pointer rounded-full border border-[var(--bd)] bg-transparent text-[13.5px] font-semibold text-[var(--tx)] hover:text-[var(--rd)]"
        >
          Cancel
        </button>
      );
    }

    if (item.st === 'need' || item.st === 'new') {
      return (
        <div className="flex items-center gap-[10px]">
          <button
            type="button"
            onClick={handleClose}
            className="vigil-press h-[42px] cursor-pointer rounded-full border border-[var(--bd)] bg-transparent px-[16px] text-[13.5px] font-medium text-[var(--tx)] hover:bg-[var(--s2)]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={scheduleBusy || !canPrepareApplication}
            onClick={handlePrepareSubmit}
            className="vigil-press h-[42px] flex-1 cursor-pointer rounded-full border-0 bg-[var(--pr)] px-[16px] text-[13.5px] font-semibold text-[var(--pt)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Continue
          </button>
        </div>
      );
    }

    if (item.st === 'skip') {
      return (
        <div className="flex items-center gap-[10px]">
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            aria-label="Remove opportunity"
            className="vigil-press flex h-[42px] w-[42px] cursor-pointer items-center justify-center rounded-full border border-[var(--bd)] bg-transparent text-[var(--mu)] hover:text-[var(--rd)]"
          >
            <Trash2 className="h-[16px] w-[16px]" />
          </button>
          <button
            type="button"
            onClick={() => onRestore(item.id)}
            className="vigil-press h-[42px] flex-1 cursor-pointer rounded-full border-0 bg-[var(--pr)] px-[16px] text-[13.5px] font-semibold text-[var(--pt)] hover:opacity-90"
          >
            Restore
          </button>
        </div>
      );
    }

    if (item.st === 'done') {
      return (
        <div className="flex items-center justify-between gap-[10px]">
          <span className="inline-flex items-center gap-[6px] text-[13px] font-medium text-[var(--pr)]">
            <CheckCircle2 className="h-[15px] w-[15px]" />
            Submitted
          </span>
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            className="cursor-pointer border-0 bg-transparent px-[6px] py-[6px] text-[13px] font-medium text-[var(--mu)] hover:text-[var(--rd)]"
          >
            Remove
          </button>
        </div>
      );
    }

    // Ready state: 1 quiet left action + 1 decisive primary action
    return (
      <div className="flex w-full flex-col gap-[9px]">
        {!canApproveSubmit && (
          <p className="m-0 text-[12px] text-[var(--warn-tx)]">
            {item.formScanComplete !== true
              ? 'Scan every form step before approving submission.'
              : `${missingForSubmit.length} required field${missingForSubmit.length === 1 ? '' : 's'} still need an answer or attachment.`}
          </p>
        )}
        <div className="flex items-center gap-[10px]">
          <button
            type="button"
            onClick={() => onMarkSubmitted(item.id)}
            className="vigil-press h-[42px] cursor-pointer rounded-full border border-[var(--bd)] bg-transparent px-[14px] text-[13px] font-medium text-[var(--tx)] whitespace-nowrap hover:bg-[var(--s2)]"
          >
            Mark submitted
          </button>
          <button
            type="button"
            disabled={scheduleBusy || status === 'running' || !canApproveSubmit}
            onClick={triggerSubmit}
            className="vigil-press inline-flex h-[42px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-full border-0 bg-[var(--pr)] px-[16px] text-[13.5px] font-semibold text-[var(--pt)] whitespace-nowrap hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {status === 'running' ? (
              <>
                <Loader2 className="h-[14px] w-[14px] animate-spin" />
                Submitting…
              </>
            ) : (
              'Approve & submit'
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className={`fixed inset-0 z-30 flex items-end justify-center bg-[var(--scrim)] backdrop-blur-[2px] lg:items-stretch lg:justify-end ${
        closing ? 'anim-backdrop-out' : 'anim-backdrop-in'
      }`}
    >
      <div
        className={`flex max-h-[92vh] w-full max-w-[540px] flex-col rounded-t-[28px] border border-[var(--bd)] bg-[var(--s)] lg:h-full lg:max-h-full lg:w-[500px] lg:max-w-[92vw] lg:rounded-none lg:rounded-l-[26px] lg:border-y-0 lg:border-r-0 ${
          closing ? 'anim-sheet-down' : 'anim-sheet-up'
        }`}
        style={{ boxShadow: 'var(--sh-menu)' }}
      >
        {/* Mobile grab handle */}
        <div
          aria-hidden="true"
          className="mx-auto mt-[10px] h-[4px] w-[34px] shrink-0 rounded-full bg-[var(--bd-strong)] lg:hidden"
        />

        {/* Minimal Pinned Header */}
        <div className="shrink-0 border-b border-[var(--bd)] px-[22px] pt-[14px] lg:pt-[22px]">
          <div className="flex items-start justify-between gap-[12px] pb-[14px]">
            <div className="min-w-0 flex-1">
              <h2 className="font-display line-clamp-2 text-[19px] font-bold leading-[1.24] tracking-[-0.02em] text-[var(--tx)] [overflow-wrap:anywhere] sm:text-[21px]">
                {item.title}
              </h2>
              <div className="mt-[4px] flex flex-wrap items-center gap-x-[10px] gap-y-[2px] text-[12.5px] text-[var(--mu)]">
                <span className="truncate">{item.provider}</span>
                {days !== null && (
                  <span className={`shrink-0 whitespace-nowrap tabular-nums ${days >= 0 && days <= 14 ? 'font-medium text-[var(--rd)]' : ''}`}>
                    {days < 0 ? 'Closed' : `${days}d left`}
                  </span>
                )}
                {isSafeHttpsUrl(item.url) && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-[2px] whitespace-nowrap font-medium text-[var(--pr)] no-underline hover:underline"
                  >
                    Open link
                    <ArrowUpRight className="h-[12px] w-[12px]" />
                  </a>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close"
              className="flex h-[32px] w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent text-[var(--mu)] transition-colors hover:bg-[var(--s2)] hover:text-[var(--tx)]"
            >
              <X className="h-[17px] w-[17px]" />
            </button>
          </div>

          {isReadyOrDone && (
            <div className="flex items-center gap-[22px]">
              {(
                [
                  ['apply', 'Application'],
                  ['saved', 'Saved details'],
                ] as const
              ).map(([tabKey, label]) => {
                const active = activeTab === tabKey;
                return (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setActiveTab(tabKey)}
                    className={`relative cursor-pointer border-0 bg-transparent px-0 pb-[11px] text-[13px] whitespace-nowrap transition-colors ${
                      active
                        ? 'font-semibold text-[var(--tx)]'
                        : 'font-medium text-[var(--mu)] hover:text-[var(--tx)]'
                    }`}
                  >
                    {label}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="anim-tab-line absolute right-0 -bottom-[1px] left-0 h-[2px] bg-[var(--tx)]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="vigil-scroll min-h-0 flex-1 overflow-y-auto px-[22px] py-[20px]">
          {renderBody()}
        </div>

        {/* Decisive Sticky Footer */}
        <div className="pb-safe-sheet shrink-0 border-t border-[var(--bd)] bg-[var(--s)] px-[22px] pt-[12px]">
          {renderFooter()}
        </div>
      </div>
    </div>
  );
}
