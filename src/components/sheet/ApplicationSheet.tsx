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
  Trash2,
  X,
} from 'lucide-react';
import { PREP_STEPS, PROFILE_FIELDS } from '../../constants/vigil';
import type {
  AutomationJobSummary,
  AutomationMode,
  DocumentRecord,
  Opportunity,
  RequirementField,
  VigilState,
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
  type ResolvedFieldResult,
} from '../../utils/vigil';
import { ClearableInput } from '../ui/ClearableInput';
import { CustomSelect } from '../ui/CustomSelect';
import { CopyButton } from '../ui/CopyButton';

const SOURCE_LABELS: Record<ResolvedFieldResult['source'], string> = {
  override: 'Draft',
  profile: 'Profile',
  extra: 'Saved',
  referee: 'Referee',
  awards: 'Awards',
  essay: 'Essay',
  file: 'File',
  missing: 'Missing',
};

function getFieldPlaceholder(req: RequirementField): string {
  const hay = `${req.k} ${req.l}`.toLowerCase();
  if (req.t === 'url') {
    if (hay.includes('github')) return 'https://github.com/username';
    if (hay.includes('linkedin')) return 'https://linkedin.com/in/username';
    if (hay.includes('portfolio') || hay.includes('website')) return 'https://yoursite.com';
    return 'https://…';
  }
  if (req.t === 'email') return 'name@example.com';
  if (req.t === 'tel') return '+234 800 000 0000';
  if (req.t === 'number') {
    if (hay.includes('year')) return 'e.g. 2027';
    return '';
  }
  if (hay.includes('github')) return 'e.g. username or profile handle';
  if (hay.includes('student') && hay.includes('id')) return 'e.g. 2021/123456';
  return '';
}

type SheetTab = 'apply' | 'copy';

const RUN_STAGES = [
  'Sent',
  'Browser',
  'Scan',
  'Fill',
  'Review',
] as const;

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
  onScanFieldsWithPlaywright: (item: Opportunity) => Promise<void>;
  onReopenDetails: (id: string) => void;
  onScheduleJob: (item: Opportunity, scheduledForIso: string, mode: AutomationMode) => Promise<void>;
  onCancelJob: (jobId: string) => Promise<void>;
  onDispatchJob: (jobId: string) => Promise<void>;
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

function CopyFieldRow({
  label,
  value,
  onCopyError,
}: {
  label: string;
  value: string;
  onCopyError: () => void;
}) {
  if (!value) return null;
  return (
    <div className="py-[12px] first:pt-0 last:pb-0">
      <div className="mb-[4px] flex items-center justify-between gap-[10px] text-[12px] font-medium text-[var(--mu)]">
        <span className="min-w-0 leading-[1.35] [overflow-wrap:anywhere]">{label}</span>
        <CopyButton value={value} onError={onCopyError} />
      </div>
      <div className="max-w-[65ch] whitespace-pre-wrap text-[14px] leading-[1.58] text-[var(--tx)] [overflow-wrap:anywhere]">
        {value}
      </div>
    </div>
  );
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
  return min > 0 ? `${min}m ${String(sec).padStart(2, '0')}s` : `${sec}s`;
}

function formatShortTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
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
  const [scheduleMode, setScheduleMode] = useState<AutomationMode>('fill_and_review');
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [showScheduleEditor, setShowScheduleEditor] = useState(false);
  const [showActivityLog, setShowActivityLog] = useState(false);
  const [showVariantPanel, setShowVariantPanel] = useState(false);
  const [inspectBusy, setInspectBusy] = useState(false);
  const [customEntryKeys, setCustomEntryKeys] = useState<Record<string, boolean>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setAnswers({});
    setFiles({});
    setExtraLabel('');
    setExtraValue('');
    setSaveToProfile(true);
    setClosing(false);
    setScheduleBusy(false);
    setShowScheduleEditor(false);
    setShowActivityLog(false);
    setShowVariantPanel(false);
    setCustomEntryKeys({});
    setActiveTab('apply');
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    setScheduleInput(
      scheduledJob && scheduledJob.status !== 'cancelled'
        ? toLocalDateTimeValue(new Date(scheduledJob.scheduledFor))
        : toLocalDateTimeValue(defaultScheduleDate(item.deadline))
    );
    setScheduleMode(scheduledJob?.mode || 'fill_and_review');
  }, [item?.id, scheduledJob?.id, scheduledJob?.scheduledFor]);

  // Smooth elapsed timer while a browser run is active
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

  const handleCopyError = () => {
    onNotify('Copy blocked. Select the text manually.');
  };

  const missing = missingRequirements(state, item);
  const isReadyOrDone = item.st === 'ready' || item.st === 'done';
  const pack = item.pack || { statement: '', answers: [], checklist: [] };
  const resolvedProfile = resolveProfileForItem(state, item);
  const hasActiveJob = Boolean(scheduledJob && scheduledJob.status !== 'cancelled');

  // Merge item.req with any fields discovered during Playwright scans (deduped by key)
  const formFields: RequirementField[] = (() => {
    const byKey = new Map<string, RequirementField>();
    for (const req of item.req || []) {
      byKey.set(req.k, req);
    }
    for (const disc of scheduledJob?.report?.discoveredFields || []) {
      if (!byKey.has(disc.k)) {
        byKey.set(disc.k, disc);
      } else {
        const existing = byKey.get(disc.k)!;
        if ((!existing.options || existing.options.length === 0) && disc.options?.length) {
          byKey.set(disc.k, { ...existing, options: disc.options });
        }
      }
    }
    return Array.from(byKey.values());
  })();
  const matchedProfileCount = Math.max(0, formFields.length - missing.length);

  // Build list of fields/docs where user has 2+ saved options to choose from for THIS application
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
      'skills',
      'bio',
    ])
  );
  const multiOptionFields = candidateKeys
    .map((key) => {
      const choices = getFieldChoices(state, key);
      if (choices.length < 2) return null;
      const reqLabel = item.req.find((r) => r.k === key)?.l;
      const profileLabel = PROFILE_FIELDS.find((f) => f.key === key)?.label;
      return {
        key,
        label: reqLabel || profileLabel || key,
        choices,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const multiDocReqs = item.req
    .filter((r) => r.t === 'file')
    .map((req) => {
      const docs = getMatchingDocs(state, req.k, req.l);
      if (docs.length < 2) return null;
      return { req, docs };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const totalVariants = multiOptionFields.length + multiDocReqs.length;

  const renderVariantPickers = (collapsible = false) => {
    if (totalVariants === 0) return null;
    const controls = (
      <div className="flex flex-col gap-[10px]">
        {multiOptionFields.map(({ key, label, choices }) => {
          const activeVal = item.ans?.[key]?.trim() || choices[0].value;
          const matchedValue = choices.some((c) => c.value === activeVal)
            ? activeVal
            : choices[0].value;
          return (
            <div key={key}>
              <label className="mb-[4px] block text-[12px] font-medium text-[var(--mu)]">
                {label}
              </label>
              <CustomSelect
                value={matchedValue}
                onChange={(val) => onSelectFieldChoice(item.id, key, String(val))}
                ariaLabel={`Choose ${label} for this application`}
                options={choices.map((c) => ({
                  value: c.value,
                  label: `${c.label} · ${c.value}`,
                }))}
              />
            </div>
          );
        })}
        {multiDocReqs.map(({ req, docs }) => {
          const activeDocId = item.docChoices?.[req.k] || docs[0].id;
          const matchedDocId = docs.some((d) => d.id === activeDocId)
            ? activeDocId
            : docs[0].id;
          return (
            <div key={`doc-${req.k}`}>
              <label className="mb-[4px] block text-[12px] font-medium text-[var(--mu)]">
                {req.l}
              </label>
              <CustomSelect
                value={matchedDocId}
                onChange={(val) => onSelectDocChoice(item.id, req.k, String(val))}
                ariaLabel={`Choose ${req.l} file for this application`}
                options={docs.map((d) => ({
                  value: d.id,
                  label: `${d.l} (${d.n})`,
                }))}
              />
            </div>
          );
        })}
      </div>
    );

    if (!collapsible) {
      return (
        <div className="rounded-[12px] border border-[var(--bd)] bg-[var(--bg)]/60 p-[14px]">
          <div className="mb-[10px] text-[12px] font-semibold text-[var(--mu)]">
            Use for this application
          </div>
          {controls}
        </div>
      );
    }

    return (
      <div className="rounded-[12px] border border-[var(--bd)] bg-[var(--s)]">
        <button
          type="button"
          onClick={() => setShowVariantPanel((v) => !v)}
          className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-[10px] border-0 bg-transparent px-[14px] py-[10px] text-left"
        >
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-[var(--tx)]">
              Profile values for this application
            </div>
            <div className="text-[12px] text-[var(--mu)]">
              {totalVariants} field{totalVariants === 1 ? '' : 's'} with multiple saved options
            </div>
          </div>
          {showVariantPanel ? (
            <ChevronUp className="h-[16px] w-[16px] shrink-0 text-[var(--mu)]" />
          ) : (
            <ChevronDown className="h-[16px] w-[16px] shrink-0 text-[var(--mu)]" />
          )}
        </button>
        {showVariantPanel && (
          <div className="border-t border-[var(--bd)] px-[14px] pt-[12px] pb-[14px]">
            {controls}
          </div>
        )}
      </div>
    );
  };

  const profileKeySet = new Set(PROFILE_FIELDS.map((f) => f.key));
  const details: [string, string][] = [
    ...PROFILE_FIELDS.map(
      (f): [string, string] => [f.label, resolvedProfile[f.key] || '']
    ),
    ...state.extra.map((x): [string, string] => [x.l, x.v]),
    ...Object.entries(item.ans || {})
      .filter(([k]) => !profileKeySet.has(k))
      .map(([k, v]): [string, string] => [
        item.req.find((r) => r.k === k)?.l || k,
        v,
      ]),
  ].filter((pair) => Boolean(pair[1]));

  const resolvedFormFieldPairs = formFields
    .map((req) => {
      const resolved = resolveFieldValue(state, item, req.k, req.t, req.l);
      return { req, resolved };
    })
    .filter(({ resolved }) => Boolean(resolved.value));

  const allCopyText = resolvedFormFieldPairs
    .filter(({ req }) => req.t !== 'file')
    .map(({ req, resolved }) => `${req.l}:\n${resolved.value}`)
    .join('\n\n');

  const handlePrepareSubmit = () => {
    const collectedAnswers: Record<string, { label: string; value: string }> = {};
    missing.forEach((req) => {
      if (req.t !== 'file') {
        const val = (answers[req.k] || '').trim();
        if (val) collectedAnswers[req.k] = { label: req.l, value: val };
      }
    });

    const collectedFiles: DocumentRecord[] = [];
    missing.forEach((req) => {
      if (req.t === 'file' && files[req.k]) {
        collectedFiles.push({
          id: uid(),
          k: req.k,
          l: req.l,
          n: files[req.k].name,
        });
      }
    });

    const el = extraLabel.trim();
    const ev = extraValue.trim();
    const extra = el && ev ? { label: el, value: ev } : null;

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
        Object.entries(state.p).filter(
          ([k]) => !/pass(word|code)?|secret|token|pin/i.test(k)
        )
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
      answers: formFields
        .filter((req) => req.t !== 'file')
        .map((req) => {
          const val = resolveFieldValue(state, item, req.k, req.t, req.l).value;
          return val ? { q: req.l, a: val } : null;
        })
        .filter(Boolean),
      checklist: pack.checklist || [],
      documents: state.docs.map((d) => ({ label: d.l, filename: d.n })),
    };
    const blob = new Blob([JSON.stringify(exportPack, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vigil-autofill-${slug || 'pack'}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify('Autofill pack downloaded.');
  };

  const activeDeadline = daysUntil(item.deadline);
  const presetOptions = [
    { label: 'In 1 hour', getDate: () => new Date(Date.now() + 3600_000) },
    {
      label: 'Tomorrow 9 AM',
      getDate: () => {
        const dt = new Date();
        dt.setDate(dt.getDate() + 1);
        dt.setHours(9, 0, 0, 0);
        return dt;
      },
    },
    ...(activeDeadline !== null && activeDeadline >= 3
      ? [
          {
            label: '2 days before',
            getDate: () => {
              const dt = new Date(item.deadline);
              dt.setDate(dt.getDate() - 2);
              dt.setHours(9, 0, 0, 0);
              return dt;
            },
          },
        ]
      : []),
    ...(activeDeadline !== null && activeDeadline >= 8
      ? [
          {
            label: '1 week before',
            getDate: () => {
              const dt = new Date(item.deadline);
              dt.setDate(dt.getDate() - 7);
              dt.setHours(9, 0, 0, 0);
              return dt;
            },
          },
        ]
      : []),
  ];

  const renderAutomationCard = () => {
    const job = hasActiveJob ? scheduledJob : null;
    const status = job?.status;
    const progressLog = job?.progress?.log || [];
    const currentStepIdx =
      status === 'ready_for_review' || status === 'action_needed' || status === 'completed'
        ? 5
        : status === 'running'
          ? Math.max(1, job?.progress?.stepIndex || 1)
          : status === 'scheduled'
            ? 0
            : 0;
    const elapsed = status === 'running'
      ? formatElapsed(job?.dispatchedAt || job?.updatedAt, nowMs)
      : '';

    const statusIcon =
      status === 'running' ? (
        <Loader2 className="h-[16px] w-[16px] shrink-0 animate-spin text-[var(--pr)]" />
      ) : status === 'ready_for_review' || status === 'completed' ? (
        <CheckCircle2 className="h-[16px] w-[16px] shrink-0 text-[var(--pr)]" />
      ) : status === 'action_needed' ? (
        <AlertTriangle className="h-[16px] w-[16px] shrink-0 text-[var(--warn-tx)]" />
      ) : status === 'error' ? (
        <AlertCircle className="h-[16px] w-[16px] shrink-0 text-[var(--rd)]" />
      ) : status === 'scheduled' ? (
        <Clock className="h-[16px] w-[16px] shrink-0 text-[var(--mu)]" />
      ) : (
        <Play className="h-[15px] w-[15px] shrink-0 text-[var(--pr)]" />
      );

    const headingText = !job
      ? 'Apply in cloud browser'
      : status === 'running'
        ? job.mode === 'submit_approved'
          ? 'Submitting your application…'
          : 'Filling your application…'
        : status === 'completed' && job.report?.submitted
          ? 'Submitted in cloud browser'
          : status === 'ready_for_review'
            ? `Filled ${job.report?.filledCount || 0} field${job.report?.filledCount === 1 ? '' : 's'} — ready to approve`
            : status === 'action_needed'
              ? 'Needs your check on the portal'
              : status === 'error'
                ? 'Browser run did not finish'
                : status === 'completed'
                  ? 'Marked as submitted'
                  : `Scheduled · ${new Date(job.scheduledFor).toLocaleString([], {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`;

    const detailLine = !job
      ? 'Review the form fields & answers below, then tap Approve & submit to fill and submit in the cloud browser with a confirmation screenshot.'
      : status === 'running'
        ? job.progress?.detail || 'Waiting for the cloud browser to start…'
        : job.report?.summary ||
          (status === 'scheduled'
            ? 'Runs automatically at the scheduled time and notifies you when done.'
            : 'We’ll alert you as soon as this finishes or needs help.');

    return (
      <div
        className={`rounded-[14px] border p-[15px] ${
          status === 'error'
            ? 'border-[var(--rd)]/35 bg-[var(--rd)]/[0.04]'
            : status === 'action_needed'
              ? 'border-[var(--warn-bd)] bg-[var(--warn-bg)]/50'
              : 'border-[var(--bd)] bg-[var(--bg)]/60'
        }`}
      >
        {/* Top status row */}
        <div className="flex items-start justify-between gap-[10px]">
          <div className="flex min-w-0 flex-1 items-start gap-[9px]">
            <span className="mt-[2px] flex shrink-0 items-center">{statusIcon}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-x-[8px] gap-y-[2px]">
                <h3 className="m-0 text-[14px] font-semibold leading-[1.35] text-[var(--tx)] [overflow-wrap:anywhere]">
                  {headingText}
                </h3>
                {elapsed && (
                  <span className="tabular-nums text-[12px] font-medium text-[var(--mu)]">
                    {elapsed}
                  </span>
                )}
              </div>
              <p className="m-0 mt-[4px] text-[13px] leading-[1.48] text-[var(--mu)] [overflow-wrap:anywhere]">
                {detailLine}
              </p>
            </div>
          </div>
        </div>

        {/* 5-step progress track when running or finished */}
        {job && (status === 'running' || status === 'ready_for_review' || status === 'action_needed' || status === 'error') && (
          <div className="mt-[13px] grid grid-cols-5 gap-[5px]">
            {RUN_STAGES.map((stageLabel, idx) => {
              const stepNum = idx + 1;
              const isReached = stepNum <= currentStepIdx;
              const isFailedHere = status === 'error' && stepNum === currentStepIdx;
              const isCurrentRunning = status === 'running' && stepNum === currentStepIdx;
              return (
                <div key={stageLabel}>
                  <div
                    className={`h-[4px] rounded-full transition-colors duration-300 ${
                      isFailedHere
                        ? 'bg-[var(--rd)]'
                        : isReached
                          ? isCurrentRunning
                            ? 'bg-[var(--pr)]/70 animate-pulse'
                            : 'bg-[var(--pr)]'
                          : 'bg-[var(--bd)]'
                    }`}
                  />
                  <span
                    className={`mt-[4px] block truncate text-[10.5px] font-medium ${
                      isFailedHere
                        ? 'text-[var(--rd)]'
                        : isReached
                          ? 'text-[var(--tx)]'
                          : 'text-[var(--mu)]'
                    }`}
                  >
                    {stageLabel}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Confirmation proof or clear next-step guidance */}
        {status === 'completed' && job?.report?.submitted && job.report.confirmationText && (
          <div className="mt-[11px] rounded-[9px] border border-[var(--pr)]/30 bg-[var(--pl)]/50 px-[11px] py-[9px] text-[12px] leading-[1.48] text-[var(--tx)] [overflow-wrap:anywhere]">
            <span className="font-semibold text-[var(--pr)]">Portal receipt:</span>{' '}
            {job.report.confirmationText}
          </div>
        )}
        {status === 'ready_for_review' && (
          <div className="mt-[11px] rounded-[9px] border border-[var(--bd)] bg-[var(--s)] px-[11px] py-[9px] text-[12px] leading-[1.48] text-[var(--mu)]">
            Reviewed the fields below? Tap <span className="font-semibold text-[var(--tx)]">Approve &amp; submit</span> to submit in the cloud browser and save a receipt screenshot. (Stops safely if a CAPTCHA, login wall, or validation error appears.)
          </div>
        )}

        {/* Inline error detail */}
        {status === 'error' && job?.report?.error && (
          <p className="m-0 mt-[10px] rounded-[9px] border border-[var(--rd)]/25 bg-[var(--s)] px-[11px] py-[8px] text-[12px] leading-[1.45] text-[var(--rd)] [overflow-wrap:anywhere]">
            {job.report.error}
          </p>
        )}

        {/* Expandable live activity log */}
        {progressLog.length > 0 && (
          <div className="mt-[10px]">
            <button
              type="button"
              onClick={() => setShowActivityLog((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-[4px] border-0 bg-transparent p-0 text-[12px] font-medium text-[var(--mu)] hover:text-[var(--tx)]"
            >
              {showActivityLog ? (
                <ChevronUp className="h-[13px] w-[13px]" />
              ) : (
                <ChevronDown className="h-[13px] w-[13px]" />
              )}
              <span>
                {showActivityLog ? 'Hide' : 'Show'} activity ({progressLog.length})
              </span>
            </button>
            {showActivityLog && (
              <div className="mt-[8px] flex flex-col gap-[6px] rounded-[10px] border border-[var(--bd)] bg-[var(--s)] px-[11px] py-[9px]">
                {progressLog.map((entry, idx) => (
                  <div
                    key={`${entry.at}-${idx}`}
                    className="flex items-start justify-between gap-[10px] text-[12px] leading-[1.4]"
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
          </div>
        )}

        {/* Inline Report Details (Page proof / Filled label→value / Files / Missing / Manual) */}
        {job?.report && (job.report.pageTitle || job.report.finalUrl) && (
          <div className="mt-[11px] flex flex-wrap items-center gap-x-[6px] gap-y-[2px] border-t border-[var(--bd)] pt-[9px] text-[11.5px] leading-[1.4] text-[var(--mu)]">
            <span>On page:</span>
            <span className="min-w-0 font-medium text-[var(--tx)] [overflow-wrap:anywhere]">
              {job.report.pageTitle || (job.report.finalUrl ? formatHostname(job.report.finalUrl) : 'Portal')}
            </span>
            {job.report.finalUrl && (
              <span>({formatHostname(job.report.finalUrl)})</span>
            )}
            {job.report.followedApplyLink && (
              <span className="font-medium text-[var(--pr)]">· Followed Apply link</span>
            )}
          </div>
        )}

        {job?.report?.formDetected === false &&
          !job.report.requiresLogin &&
          !job.report.hasCaptcha &&
          job.report.portalOpen !== false &&
          job.mode !== 'preflight_check' && (
            <div className="mt-[10px] rounded-[9px] border border-[var(--warn-bd)] bg-[var(--warn-bg)] px-[11px] py-[8px] text-[12px] leading-[1.45] text-[var(--warn-tx)]">
              No application form was found on this page — it looks like an info or landing page. Click{' '}
              <span className="font-semibold">Open form</span> to grab the direct application link and try again.
            </div>
          )}

        {(job?.report?.filledFieldDetails || []).length > 0 ? (
          <div className="mt-[12px] border-t border-[var(--bd)] pt-[11px]">
            <div className="tabular-nums mb-[6px] text-[12px] font-semibold text-[var(--pr)]">
              Filled ({job!.report!.filledFieldDetails!.length})
            </div>
            <div className="flex flex-col gap-[5px] rounded-[10px] border border-[var(--bd)] bg-[var(--s)] px-[10px] py-[8px]">
              {job!.report!.filledFieldDetails!.map((entry, idx) => (
                <div
                  key={`${entry.label}-${idx}`}
                  className="grid grid-cols-1 gap-[2px] border-b border-[var(--bd)]/70 pb-[5px] text-[12px] leading-[1.38] last:border-b-0 last:pb-0 sm:grid-cols-[minmax(110px,36%)_1fr] sm:gap-[8px]"
                >
                  <span className="font-medium text-[var(--mu)] [overflow-wrap:anywhere]">
                    {entry.label}
                  </span>
                  <span className="flex items-start gap-[5px] text-[var(--tx)] [overflow-wrap:anywhere]">
                    <Check
                      className="mt-[2.5px] h-[11px] w-[11px] shrink-0 text-[var(--pr)]"
                      strokeWidth={2.6}
                    />
                    <span>{entry.value}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (job?.report?.filledFields || []).length > 0 ? (
          <div className="mt-[12px] border-t border-[var(--bd)] pt-[11px]">
            <div className="tabular-nums mb-[6px] text-[12px] font-semibold text-[var(--pr)]">
              Filled ({job!.report!.filledFields.length})
            </div>
            <ul className="m-0 grid list-none grid-cols-1 gap-x-[12px] gap-y-[4px] p-0 text-[12.5px] leading-[1.4] text-[var(--tx)] sm:grid-cols-2">
              {job!.report!.filledFields.map((field, idx) => (
                <li key={`${field}-${idx}`} className="flex items-start gap-[6px]">
                  <Check
                    className="mt-[2.5px] h-[12px] w-[12px] shrink-0 text-[var(--pr)]"
                    strokeWidth={2.5}
                  />
                  <span className="[overflow-wrap:anywhere]">{field}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {(job?.report?.uploadedFiles || []).length > 0 && (
          <div className="mt-[11px] border-t border-[var(--bd)] pt-[10px]">
            <div className="tabular-nums mb-[5px] text-[12px] font-semibold text-[var(--pr)]">
              Attached ({job!.report!.uploadedFiles!.length})
            </div>
            <ul className="m-0 flex list-none flex-col gap-[4px] p-0 text-[12.5px] leading-[1.4] text-[var(--tx)]">
              {job!.report!.uploadedFiles!.map((fileLabel, idx) => (
                <li key={`${fileLabel}-${idx}`} className="flex items-start gap-[6px]">
                  <Check
                    className="mt-[2.5px] h-[12px] w-[12px] shrink-0 text-[var(--pr)]"
                    strokeWidth={2.5}
                  />
                  <span className="[overflow-wrap:anywhere]">{fileLabel}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {(job?.report?.missingRequiredFields || []).length > 0 && (
          <div className="mt-[11px] border-t border-[var(--bd)] pt-[10px]">
            <div className="mb-[5px] flex items-center justify-between gap-[8px]">
              <span className="tabular-nums text-[12px] font-semibold text-[var(--warn-tx)]">
                Missing required ({job!.report!.missingRequiredFields!.length})
              </span>
              <button
                type="button"
                onClick={() => onReopenDetails(item.id)}
                className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-semibold text-[var(--pr)] hover:underline"
              >
                Answer them
              </button>
            </div>
            <ul className="m-0 flex list-none flex-col gap-[3px] p-0 text-[12.5px] text-[var(--mu)]">
              {job!.report!.missingRequiredFields!.slice(0, 6).map((f) => (
                <li key={f.k} className="[overflow-wrap:anywhere]">
                  • {f.l}
                </li>
              ))}
            </ul>
          </div>
        )}

        {(job?.report?.manualItems || []).length > 0 && (
          <div className="mt-[11px] border-t border-[var(--bd)] pt-[10px]">
            <div className="mb-[4px] text-[12px] font-semibold text-[var(--mu)]">
              Left for you to finish
            </div>
            <ul className="m-0 flex list-none flex-col gap-[3px] p-0 text-[12.5px] text-[var(--mu)]">
              {job!.report!.manualItems.slice(0, 6).map((manual, idx) => (
                <li key={`${manual}-${idx}`} className="[overflow-wrap:anywhere]">
                  • {manual}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Primary Action Row */}
        {item.st === 'ready' && (
          <div className="mt-[13px] flex flex-wrap items-center gap-[8px]">
            {(job?.report?.missingRequiredFields || []).length > 0 && (
              <button
                type="button"
                onClick={() => onReopenDetails(item.id)}
                className="vigil-press inline-flex min-h-[38px] cursor-pointer items-center gap-[6px] whitespace-nowrap rounded-[10px] border border-[var(--warn-bd)] bg-[var(--warn-bg)] px-[13px] text-[12.5px] font-semibold text-[var(--warn-tx)]"
              >
                Answer {job!.report!.missingRequiredFields!.length} missing
              </button>
            )}

            {status === 'scheduled' ? (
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
                className="vigil-press inline-flex min-h-[38px] cursor-pointer items-center gap-[6px] whitespace-nowrap rounded-[10px] border-0 bg-[var(--pr)] px-[13px] text-[12.5px] font-semibold text-[var(--pt)] disabled:opacity-50"
              >
                <Play className="h-[12px] w-[12px]" />
                {githubDispatchConfigured ? 'Run now' : 'Queue next'}
              </button>
            ) : (
              status !== 'running' && (
                <>
                  <button
                    type="button"
                    disabled={scheduleBusy}
                    onClick={async () => {
                      setScheduleBusy(true);
                      try {
                        await onApproveAndSubmit(item);
                      } finally {
                        setScheduleBusy(false);
                      }
                    }}
                    className="vigil-press inline-flex min-h-[38px] cursor-pointer items-center gap-[6px] whitespace-nowrap rounded-[10px] border-0 bg-[var(--pr)] px-[13px] text-[12.5px] font-semibold text-[var(--pt)] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-[13px] w-[13px]" />
                    Approve &amp; submit
                  </button>
                  <button
                    type="button"
                    disabled={scheduleBusy}
                    onClick={async () => {
                      setScheduleBusy(true);
                      try {
                        await onRunAutomationNow(item);
                      } finally {
                        setScheduleBusy(false);
                      }
                    }}
                    className="vigil-press inline-flex min-h-[38px] cursor-pointer items-center gap-[5px] whitespace-nowrap rounded-[10px] border border-[var(--bd)] bg-[var(--s)] px-[12px] text-[12.5px] font-semibold text-[var(--tx)] hover:bg-[var(--s2)] disabled:opacity-50"
                  >
                    <Play className="h-[11.5px] w-[11.5px]" />
                    {status === 'error' ? 'Dry run retry' : 'Fill & pause'}
                  </button>
                </>
              )
            )}

            {(() => {
              const runLink = job?.report?.artifactRunUrl || job?.actionsUrl;
              if (!runLink || !isSafeHttpsUrl(runLink)) return null;
              return (
                <a
                  href={runLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[38px] items-center gap-[4px] whitespace-nowrap rounded-[10px] border border-[var(--bd)] bg-[var(--s)] px-[12px] text-[12.5px] font-semibold text-[var(--tx)] no-underline hover:bg-[var(--s2)]"
                >
                  {status === 'ready_for_review' || status === 'action_needed'
                    ? 'Screenshot'
                    : 'Actions logs'}
                  <ArrowUpRight className="h-[13px] w-[13px]" />
                </a>
              );
            })()}

            {job?.report?.finalUrl && isSafeHttpsUrl(job.report.finalUrl) && (
              <a
                href={job.report.finalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-[4px] whitespace-nowrap rounded-[10px] border border-[var(--bd)] bg-[var(--s)] px-[12px] text-[12.5px] font-semibold text-[var(--tx)] no-underline hover:bg-[var(--s2)]"
              >
                Open portal
                <ArrowUpRight className="h-[13px] w-[13px]" />
              </a>
            )}

            <button
              type="button"
              onClick={() => setShowScheduleEditor((v) => !v)}
              className={`vigil-press inline-flex min-h-[38px] cursor-pointer items-center gap-[5px] whitespace-nowrap rounded-[10px] border px-[12px] text-[12.5px] font-semibold ${
                showScheduleEditor
                  ? 'border-[var(--pr)]/40 bg-[var(--pl)] text-[var(--pr)]'
                  : 'border-[var(--bd)] bg-[var(--s)] text-[var(--tx)] hover:bg-[var(--s2)]'
              }`}
            >
              <CalendarClock className="h-[13px] w-[13px]" />
              Schedule
            </button>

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
                className="min-h-[38px] cursor-pointer whitespace-nowrap rounded-[10px] border-0 bg-transparent px-[8px] text-[12.5px] font-medium text-[var(--mu)] hover:text-[var(--rd)] disabled:opacity-50"
              >
                Cancel
              </button>
            )}
          </div>
        )}

        {/* Inline collapsible scheduler — no awkward separate tab */}
        {showScheduleEditor && item.st === 'ready' && (
          <div className="mt-[13px] flex flex-col gap-[12px] border-t border-[var(--bd)] pt-[13px]">
            <label className="flex cursor-pointer items-center justify-between gap-[12px]">
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold text-[var(--tx)]">
                  Auto-fill when drafts finish
                </span>
                <span className="block text-[12px] text-[var(--mu)]">
                  Start automatically once details are complete
                </span>
              </span>
              <input
                type="checkbox"
                checked={autoRunWhenReady}
                onChange={(e) => onToggleAutoRun(e.target.checked)}
                className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-[var(--pr)]"
              />
            </label>

            <div>
              <div className="mb-[6px] text-[12px] font-semibold text-[var(--mu)]">
                Quick pick
              </div>
              <div className="grid grid-cols-2 gap-[7px]">
                {presetOptions.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setScheduleInput(toLocalDateTimeValue(preset.getDate()))}
                    className="vigil-press min-h-[38px] cursor-pointer rounded-[9px] border border-[var(--bd)] bg-[var(--s)] px-[10px] text-[12.5px] font-medium text-[var(--tx)] hover:border-[var(--pr)]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-[4px] block text-[12px] font-semibold text-[var(--mu)]">
                Exact date &amp; time
              </label>
              <input
                type="datetime-local"
                value={scheduleInput}
                onChange={(e) => setScheduleInput(e.target.value)}
                aria-label="Choose date and time for automated run"
                className="vigil-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-[4px] rounded-[10px] border border-[var(--bd)] bg-[var(--s)] p-[3px] sm:grid-cols-4">
              {(
                [
                  ['submit_approved', 'Approve & submit'],
                  ['fill_and_review', 'Fill & pause'],
                  ['scan_fields', 'Scan fields'],
                  ['preflight_check', 'Check live'],
                ] as const
              ).map(([modeKey, label]) => (
                <button
                  key={modeKey}
                  type="button"
                  onClick={() => setScheduleMode(modeKey)}
                  className={`min-h-[34px] cursor-pointer rounded-[7px] border-0 px-[6px] text-[12px] font-semibold whitespace-nowrap transition-all ${
                    scheduleMode === modeKey
                      ? 'bg-[var(--pl)] text-[var(--pr)]'
                      : 'bg-transparent text-[var(--mu)] hover:text-[var(--tx)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={scheduleBusy || !scheduleInput}
              onClick={async () => {
                const parsed = new Date(scheduleInput);
                if (Number.isNaN(parsed.getTime())) {
                  onNotify('Pick a valid date and time.');
                  return;
                }
                setScheduleBusy(true);
                try {
                  await onScheduleJob(item, parsed.toISOString(), scheduleMode);
                  setShowScheduleEditor(false);
                } finally {
                  setScheduleBusy(false);
                }
              }}
              className="vigil-press inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-[7px] rounded-[10px] border-0 bg-[var(--pr)] px-[14px] text-[13.5px] font-semibold text-[var(--pt)] hover:opacity-90 disabled:opacity-50"
            >
              <CalendarClock className="h-[15px] w-[15px]" />
              {scheduleBusy
                ? 'Saving…'
                : job
                  ? 'Update schedule'
                  : 'Save schedule'}
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderBody = () => {
    if (item.st === 'need' || item.st === 'new') {
      return (
        <div>
          {isSafeHttpsUrl(item.url) && (
            <div className="mb-[16px] rounded-[12px] border border-[var(--bd)] bg-[var(--bg)]/60 px-[14px] py-[12px]">
              <div className="flex flex-col gap-[10px] sm:flex-row sm:items-start sm:justify-between">
                <span className="min-w-0 flex-1 text-[12.5px] leading-[1.48] text-[var(--mu)] [overflow-wrap:anywhere]">
                  {item.formNotice ||
                    (item.req.length > 0
                      ? 'Check the live form to pull its exact fields before drafting.'
                      : 'No static form fields detected yet. Scan the portal to grab the exact questions.')}
                </span>
                <div className="flex shrink-0 items-center gap-[6px]">
                  <button
                    type="button"
                    disabled={inspectBusy}
                    onClick={async () => {
                      setInspectBusy(true);
                      try {
                        await onInspectForm(item);
                      } finally {
                        setInspectBusy(false);
                      }
                    }}
                    className="vigil-press inline-flex min-h-[34px] cursor-pointer items-center gap-[5px] rounded-[9px] border border-[var(--bd)] bg-[var(--s)] px-[11px] text-[12px] font-semibold text-[var(--tx)] hover:border-[var(--bd-strong)] disabled:opacity-50"
                  >
                    {inspectBusy ? (
                      <Loader2 className="h-[13px] w-[13px] animate-spin text-[var(--pr)]" />
                    ) : (
                      <ScanSearch className="h-[13px] w-[13px] text-[var(--pr)]" />
                    )}
                    Scan form
                  </button>
                  {(item.formScanStatus === 'js_challenge' ||
                    item.formScanStatus === 'needs_browser_scan' ||
                    item.req.length === 0) && (
                    <button
                      type="button"
                      disabled={scheduleBusy}
                      onClick={async () => {
                        setScheduleBusy(true);
                        try {
                          await onScanFieldsWithPlaywright(item);
                        } finally {
                          setScheduleBusy(false);
                        }
                      }}
                      className="vigil-press inline-flex min-h-[34px] cursor-pointer items-center gap-[5px] rounded-[9px] border border-[var(--bd)] bg-[var(--pl)] px-[11px] text-[12px] font-semibold text-[var(--pr)] disabled:opacity-50"
                    >
                      <Play className="h-[12px] w-[12px]" />
                      In browser
                    </button>
                  )}
                </div>
              </div>
              {item.formScanStatus === 'js_challenge' && (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-[8px] inline-flex items-center gap-[4px] text-[12px] font-semibold text-[var(--pr)] no-underline hover:underline"
                >
                  Open portal directly
                  <ArrowUpRight className="h-[13px] w-[13px]" />
                </a>
              )}
            </div>
          )}

          <p className="mt-0 mb-[16px] max-w-[62ch] text-[13.5px] leading-[1.52] text-[var(--mu)]">
            {missing.length > 0
              ? `Add ${missing.length} missing detail${missing.length === 1 ? '' : 's'} so Vigil can prepare and auto-fill this application.${
                  matchedProfileCount > 0
                    ? ` ${matchedProfileCount} already matched from your profile.`
                    : ''
                }`
              : formFields.length > 0
                ? `All ${formFields.length} required field${formFields.length === 1 ? '' : 's'} matched your saved profile. Ready to draft tailored answers.`
                : 'Scan the form above or add your own prompts below before drafting.'}
          </p>

          <div className="flex flex-col gap-[14px]">
            {missing.map((req) => {
              const selectedFile = files[req.k];
              const savedMatchingDocs =
                req.t === 'file' ? getMatchingDocs(state, req.k, req.l) : [];
              const savedFieldChoices =
                req.t !== 'file' ? getFieldChoices(state, req.k) : [];
              const useCustomEntry = Boolean(customEntryKeys[req.k]);
              const existingInputType =
                req.t === 'url' ||
                req.t === 'email' ||
                req.t === 'tel' ||
                req.t === 'number' ||
                req.t === 'date'
                  ? req.t
                  : 'text';
              return (
                <div key={req.k}>
                  <label className="mb-[5px] flex items-start justify-between gap-[8px] text-[13px] font-medium leading-[1.38] text-[var(--mu)]">
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      {req.l}
                      {req.required && (
                        <span className="ml-[3px] text-[var(--rd)]" aria-label="required">
                          *
                        </span>
                      )}
                    </span>
                    {req.t === 'file' && (
                      <span className="shrink-0 pt-[1px] text-[11.5px] font-normal text-[var(--mu)]">
                        File upload
                      </span>
                    )}
                    {req.t === 'url' && (
                      <span className="shrink-0 pt-[1px] text-[11.5px] font-normal text-[var(--mu)]">
                        Link
                      </span>
                    )}
                  </label>
                  {req.t === 'file' ? (
                    <div className="flex flex-col gap-[8px]">
                      {savedMatchingDocs.length > 0 && (
                        <CustomSelect
                          value={
                            useCustomEntry
                              ? '__upload__'
                              : item.docChoices?.[req.k] || savedMatchingDocs[0].id
                          }
                          onChange={(val) => {
                            const str = String(val);
                            if (str === '__upload__') {
                              setCustomEntryKeys((prev) => ({ ...prev, [req.k]: true }));
                            } else {
                              setCustomEntryKeys((prev) => ({ ...prev, [req.k]: false }));
                              onSelectDocChoice(item.id, req.k, str);
                            }
                          }}
                          ariaLabel={`Choose saved file for ${req.l}`}
                          options={[
                            ...savedMatchingDocs.map((d) => ({
                              value: d.id,
                              label: `${d.l} (${d.n})`,
                            })),
                            { value: '__upload__', label: 'Upload new file…' },
                          ]}
                        />
                      )}
                      {(savedMatchingDocs.length === 0 || useCustomEntry) && (
                        <div>
                          <input
                            type="file"
                            accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                setFiles((prev) => ({ ...prev, [req.k]: file }));
                              }
                            }}
                            className="vigil-input file:mr-[10px] file:cursor-pointer file:rounded-[7px] file:border-0 file:bg-[var(--s2)] file:px-[10px] file:py-[4px] file:text-[12.5px] file:font-semibold file:text-[var(--tx)]"
                          />
                          {selectedFile && (
                            <div className="mt-[5px] flex items-center justify-between gap-[8px] text-[12px] text-[var(--pr)]">
                              <span className="truncate font-medium">{selectedFile.name}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setFiles((prev) => {
                                    const next = { ...prev };
                                    delete next[req.k];
                                    return next;
                                  })
                                }
                                className="shrink-0 cursor-pointer border-0 bg-transparent p-0 text-[12px] text-[var(--mu)] hover:text-[var(--rd)]"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : req.t === 'select' && req.options && req.options.length > 0 ? (
                    <CustomSelect
                      value={answers[req.k] || ''}
                      onChange={(val) =>
                        setAnswers((prev) => ({ ...prev, [req.k]: String(val) }))
                      }
                      placeholder="Choose an option…"
                      ariaLabel={req.l}
                      options={req.options.map((opt) => ({ value: opt, label: opt }))}
                    />
                  ) : savedFieldChoices.length > 0 ? (
                    <div className="flex flex-col gap-[8px]">
                      <CustomSelect
                        value={
                          useCustomEntry ? '__custom__' : answers[req.k] || savedFieldChoices[0].value
                        }
                        onChange={(val) => {
                          const str = String(val);
                          if (str === '__custom__') {
                            setCustomEntryKeys((prev) => ({ ...prev, [req.k]: true }));
                          } else {
                            setCustomEntryKeys((prev) => ({ ...prev, [req.k]: false }));
                            setAnswers((prev) => ({ ...prev, [req.k]: str }));
                          }
                        }}
                        ariaLabel={`Choose saved value for ${req.l}`}
                        options={[
                          ...savedFieldChoices.map((c) => ({
                            value: c.value,
                            label: `${c.label} · ${c.value}`,
                          })),
                          { value: '__custom__', label: 'Enter another value…' },
                        ]}
                      />
                      {useCustomEntry && (
                        <ClearableInput
                          type={existingInputType}
                          multiline={req.t === 'textarea'}
                          placeholder={getFieldPlaceholder(req)}
                          ariaLabel={req.l}
                          value={answers[req.k] || ''}
                          onChange={(val) =>
                            setAnswers((prev) => ({ ...prev, [req.k]: val }))
                          }
                        />
                      )}
                    </div>
                  ) : (
                    <ClearableInput
                      type={existingInputType}
                      multiline={req.t === 'textarea'}
                      placeholder={getFieldPlaceholder(req)}
                      ariaLabel={req.l}
                      value={answers[req.k] || ''}
                      onChange={(val) =>
                        setAnswers((prev) => ({ ...prev, [req.k]: val }))
                      }
                    />
                  )}
                </div>
              );
            })}
          </div>

          {totalVariants > 0 && <div className="mt-[16px]">{renderVariantPickers(false)}</div>}

          <details className="mt-[14px]">
            <summary className="cursor-pointer py-[8px] text-[13.5px] font-semibold text-[var(--pr)]">
              + Add another detail
            </summary>
            <div className="mt-[6px] flex flex-col gap-[8px]">
              <ClearableInput
                value={extraLabel}
                onChange={setExtraLabel}
                placeholder="Field name"
              />
              <ClearableInput
                value={extraValue}
                onChange={setExtraValue}
                placeholder="Value"
              />
            </div>
          </details>

          <label className="mt-[14px] flex min-h-[44px] cursor-pointer items-center gap-[10px] text-[13.5px] font-medium text-[var(--tx)]">
            <input
              type="checkbox"
              checked={saveToProfile}
              onChange={(e) => setSaveToProfile(e.target.checked)}
              className="h-[19px] w-[19px] cursor-pointer accent-[var(--pr)]"
            />
            <span>Save these to my profile for next time</span>
          </label>
        </div>
      );
    }

    if (item.st === 'busy') {
      const currentStep = item.stp ?? 0;
      return (
        <div className="py-[10px]">
          <p className="mt-0 mb-[16px] text-[14px] leading-[1.5] text-[var(--mu)]">
            Drafting your tailored statement and checking every requirement.
          </p>
          <div className="flex flex-col gap-[4px]">
            {PREP_STEPS.map((label, idx) => {
              const isReached = idx <= currentStep;
              const isDone = idx < currentStep;
              return (
                <div
                  key={label}
                  className={`flex items-center gap-[12px] py-[10px] text-[14.5px] transition-colors duration-300 ${
                    isReached ? 'font-medium text-[var(--tx)]' : 'text-[var(--mu)]'
                  }`}
                >
                  <span
                    className={`flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full border-2 transition-all ${
                      isDone
                        ? 'border-[var(--pr)] bg-[var(--pr)] text-[var(--pt)]'
                        : isReached
                          ? 'border-[var(--pr)] bg-[var(--pl)] text-[var(--pr)] anim-ring-pulse'
                          : 'border-[var(--bd)]'
                    }`}
                  >
                    {isDone && <Check className="h-[13px] w-[13px]" strokeWidth={3} />}
                  </span>
                  <span>{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (isReadyOrDone) {
      if (activeTab === 'apply') {
        return (
          <div className="flex flex-col gap-[16px]">
            {renderAutomationCard()}

            {renderVariantPickers(true)}

            <div className="border-t border-[var(--bd)] pt-[14px]">
              <div className="mb-[10px] flex flex-wrap items-center justify-between gap-[8px]">
                <div className="min-w-0">
                  <span className="text-[13px] font-semibold text-[var(--tx)]">
                    Form fields &amp; responses
                  </span>
                  {formFields.length > 0 && (
                    <span className="ml-[6px] tabular-nums text-[12px] text-[var(--mu)]">
                      {formFields.length}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-[6px]">
                  {isSafeHttpsUrl(item.url) && (
                    <button
                      type="button"
                      disabled={inspectBusy}
                      onClick={async () => {
                        setInspectBusy(true);
                        try {
                          await onInspectForm(item);
                        } finally {
                          setInspectBusy(false);
                        }
                      }}
                      className="vigil-press inline-flex min-h-[30px] cursor-pointer items-center gap-[4px] rounded-[8px] border border-[var(--bd)] bg-[var(--s)] px-[9px] text-[12px] font-semibold text-[var(--tx)] hover:border-[var(--bd-strong)] disabled:opacity-50"
                    >
                      {inspectBusy ? (
                        <Loader2 className="h-[11.5px] w-[11.5px] animate-spin text-[var(--pr)]" />
                      ) : (
                        <ScanSearch className="h-[11.5px] w-[11.5px] text-[var(--pr)]" />
                      )}
                      Scan form
                    </button>
                  )}
                  {formFields.some((r) => r.t !== 'file') && (
                    <button
                      type="button"
                      onClick={() => onRegenerate(item.id)}
                      className="vigil-press inline-flex min-h-[30px] cursor-pointer items-center gap-[4px] rounded-[8px] border border-[var(--bd)] bg-[var(--s)] px-[9px] text-[12px] font-semibold text-[var(--tx)] hover:border-[var(--bd-strong)]"
                    >
                      <RotateCcw className="h-[11.5px] w-[11.5px]" />
                      Draft answers
                    </button>
                  )}
                </div>
              </div>

              {formFields.length === 0 ? (
                <div className="rounded-[12px] border border-[var(--bd)] bg-[var(--bg)]/60 p-[14px]">
                  <p className="m-0 text-[13px] leading-[1.5] text-[var(--mu)]">
                    No form fields scanned yet. Scan the portal to pull its exact questions and draft answers mapped straight to each field.
                  </p>
                  {isSafeHttpsUrl(item.url) && (
                    <div className="mt-[10px] flex flex-wrap gap-[8px]">
                      <button
                        type="button"
                        disabled={scheduleBusy}
                        onClick={async () => {
                          setScheduleBusy(true);
                          try {
                            await onScanFieldsWithPlaywright(item);
                          } finally {
                            setScheduleBusy(false);
                          }
                        }}
                        className="vigil-press inline-flex min-h-[34px] cursor-pointer items-center gap-[5px] rounded-[9px] border border-[var(--bd)] bg-[var(--pl)] px-[11px] text-[12px] font-semibold text-[var(--pr)] disabled:opacity-50"
                      >
                        <Play className="h-[12px] w-[12px]" />
                        Scan in browser
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-[13px]">
                  {formFields.map((req) => {
                    const resolved = resolveFieldValue(state, item, req.k, req.t, req.l);
                    const sourceText = SOURCE_LABELS[resolved.source];
                    const matchingDocs =
                      req.t === 'file' ? getMatchingDocs(state, req.k, req.l) : [];
                    const isLong =
                      req.t === 'textarea' || (resolved.value && resolved.value.length > 90);
                    const existingInputType =
                      req.t === 'url' ||
                      req.t === 'email' ||
                      req.t === 'tel' ||
                      req.t === 'number' ||
                      req.t === 'date'
                        ? req.t
                        : 'text';

                    return (
                      <div
                        key={req.k}
                        className="rounded-[11px] border border-[var(--bd)] bg-[var(--bg)]/45 p-[11px]"
                      >
                        <div className="mb-[6px] flex items-start justify-between gap-[8px]">
                          <div className="min-w-0 flex-1">
                            <span className="text-[12.5px] font-semibold leading-[1.35] text-[var(--tx)] [overflow-wrap:anywhere]">
                              {req.l}
                              {req.required && (
                                <span className="ml-[3px] text-[var(--rd)]" aria-label="required">
                                  *
                                </span>
                              )}
                            </span>
                            <span
                              className={`ml-[7px] text-[11px] font-medium ${
                                resolved.source === 'missing'
                                  ? 'text-[var(--warn-tx)]'
                                  : 'text-[var(--mu)]'
                              }`}
                            >
                              {sourceText}
                            </span>
                          </div>
                          {req.t !== 'file' && resolved.value && (
                            <CopyButton value={resolved.value} onError={handleCopyError} />
                          )}
                        </div>

                        {req.t === 'file' ? (
                          matchingDocs.length > 1 ? (
                            <CustomSelect
                              value={item.docChoices?.[req.k] || matchingDocs[0].id}
                              onChange={(val) =>
                                onSelectDocChoice(item.id, req.k, String(val))
                              }
                              ariaLabel={`Choose ${req.l} file`}
                              options={matchingDocs.map((d) => ({
                                value: d.id,
                                label: `${d.l} (${d.n})`,
                              }))}
                            />
                          ) : resolved.value ? (
                            <div className="flex items-center gap-[6px] text-[13px] font-medium text-[var(--pr)]">
                              <Check className="h-[13px] w-[13px] shrink-0" strokeWidth={2.5} />
                              <span className="truncate">{resolved.value}</span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onReopenDetails(item.id)}
                              className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-semibold text-[var(--warn-tx)] hover:underline"
                            >
                              Missing — upload this file
                            </button>
                          )
                        ) : req.t === 'select' && req.options && req.options.length > 0 ? (
                          <CustomSelect
                            value={resolved.value}
                            onChange={(val) =>
                              onUpdateFieldAnswer(item.id, req.k, String(val))
                            }
                            placeholder="Choose an option…"
                            ariaLabel={req.l}
                            options={req.options.map((opt) => ({ value: opt, label: opt }))}
                          />
                        ) : (
                          <ClearableInput
                            type={existingInputType}
                            multiline={Boolean(isLong)}
                            minHeight={isLong ? 88 : undefined}
                            value={resolved.value}
                            placeholder={getFieldPlaceholder(req) || 'Enter response…'}
                            ariaLabel={req.l}
                            onChange={(val) => onUpdateFieldAnswer(item.id, req.k, val)}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {(pack.checklist || []).length > 0 && (
              <div className="border-t border-[var(--bd)] pt-[14px]">
                <div className="mb-[8px] text-[12.5px] font-semibold text-[var(--mu)]">
                  Documents to attach
                </div>
                <ul className="m-0 flex list-none flex-col gap-[7px] p-0 text-[13.5px] leading-[1.48] text-[var(--tx)]">
                  {pack.checklist.map((doc, idx) => (
                    <li key={`${doc}-${idx}`} className="flex items-start gap-[8px]">
                      <Check
                        aria-hidden="true"
                        className="mt-[3px] h-[14px] w-[14px] shrink-0 text-[var(--pr)]"
                      />
                      <span className="[overflow-wrap:anywhere]">{doc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        );
      }

      // Copy sheet tab
      return (
        <div className="flex flex-col gap-[14px]">
          {renderVariantPickers(false)}
          <p className="m-0 text-[13px] leading-[1.48] text-[var(--mu)]">
            Every saved value ready to paste into the portal. Tap Copy beside any field.
          </p>
          <div className="flex flex-col divide-y divide-[var(--bd)] border-t border-[var(--bd)]">
            {details.map(([label, val], idx) => (
              <CopyFieldRow
                key={`${label}-${idx}`}
                label={label}
                value={val}
                onCopyError={handleCopyError}
              />
            ))}
          </div>
          {allCopyText && (
            <CopyButton
              value={allCopyText}
              onError={handleCopyError}
              label="Copy all form answers"
              copiedLabel="Copied ✓"
              className="vigil-press min-h-[42px] w-full cursor-pointer rounded-[10px] border border-[var(--bd)] bg-[var(--s2)] px-[14px] text-center text-[13.5px] font-semibold text-[var(--tx)] hover:border-[var(--bd-strong)]"
            />
          )}
          {pack.statement && (
            <details className="rounded-[10px] border border-[var(--bd)] bg-[var(--bg)]/50 px-[12px] py-[8px]">
              <summary className="cursor-pointer text-[12.5px] font-semibold text-[var(--mu)]">
                Saved statement draft
              </summary>
              <div className="mt-[8px] flex flex-col gap-[8px]">
                <div className="flex justify-end">
                  <CopyButton value={pack.statement} onError={handleCopyError} />
                </div>
                <ClearableInput
                  multiline
                  minHeight={140}
                  value={pack.statement}
                  onChange={(val) => onUpdateStatement(item.id, val)}
                  className="leading-[1.55]"
                  ariaLabel="Saved statement draft"
                />
              </div>
            </details>
          )}
          <button
            type="button"
            onClick={handleDownloadPack}
            className="vigil-press inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-[7px] rounded-[10px] border border-[var(--bd)] bg-transparent px-[12px] text-[13px] font-medium text-[var(--mu)] hover:bg-[var(--s2)]/60 hover:text-[var(--tx)]"
          >
            <Download className="h-[14px] w-[14px]" />
            Download desktop autofill pack
          </button>
        </div>
      );
    }

    // Skipped state
    return (
      <div className="py-[12px]">
        <p className="m-0 text-[14.5px] leading-[1.55] text-[var(--mu)]">
          You skipped this opportunity. Move it back to Matches whenever you’d like to apply.
        </p>
      </div>
    );
  };

  const renderFooter = () => {
    if (item.st === 'busy') {
      return (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => onCancelGenerate(item.id)}
            className="vigil-press min-h-[44px] w-full cursor-pointer rounded-[10px] border border-[var(--bd)] bg-transparent px-[14px] text-[14px] font-semibold text-[var(--tx)] hover:border-[var(--rd)]/50 hover:text-[var(--rd)]"
          >
            Cancel drafting
          </button>
        </div>
      );
    }

    if (item.st === 'need' || item.st === 'new') {
      return (
        <div className="flex gap-[10px]">
          <button
            type="button"
            onClick={handleClose}
            className="vigil-press min-h-[44px] flex-1 cursor-pointer rounded-[10px] border border-[var(--bd)] bg-transparent px-[14px] text-[14px] font-semibold text-[var(--tx)] hover:bg-[var(--s2)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handlePrepareSubmit}
            className="vigil-press min-h-[44px] flex-[2] cursor-pointer rounded-[10px] border-0 bg-[var(--pr)] px-[14px] text-[14px] font-semibold text-[var(--pt)] hover:opacity-90"
          >
            Prepare draft
          </button>
        </div>
      );
    }

    if (item.st === 'skip') {
      return (
        <div className="flex gap-[10px]">
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            aria-label="Remove opportunity"
            className="vigil-press flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[10px] border border-[var(--bd)] bg-transparent text-[var(--mu)] hover:text-[var(--rd)]"
          >
            <Trash2 className="h-[17px] w-[17px]" />
          </button>
          <button
            type="button"
            onClick={() => onRestore(item.id)}
            className="vigil-press min-h-[44px] flex-1 cursor-pointer rounded-[10px] border-0 bg-[var(--pr)] px-[14px] text-[14px] font-semibold text-[var(--pt)] hover:opacity-90"
          >
            Move back to Matches
          </button>
        </div>
      );
    }

    // Ready / Done footer
    return (
      <div className="flex gap-[10px]">
        {isSafeHttpsUrl(item.url) && (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="vigil-press inline-flex min-h-[44px] flex-1 items-center justify-center gap-[5px] rounded-[10px] border border-[var(--bd)] bg-[var(--s)] px-[14px] text-[14px] font-semibold text-[var(--tx)] no-underline hover:bg-[var(--s2)]"
          >
            Open portal
            <ArrowUpRight className="h-[15px] w-[15px]" />
          </a>
        )}
        {item.st === 'ready' ? (
          <button
            type="button"
            onClick={() => onMarkSubmitted(item.id)}
            className="vigil-press min-h-[44px] flex-1 cursor-pointer rounded-[10px] border-0 bg-[var(--pr)] px-[14px] text-[14px] font-semibold text-[var(--pt)] hover:opacity-90"
          >
            Mark submitted
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            className="vigil-press inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-[6px] rounded-[10px] border border-[var(--bd)] bg-transparent px-[16px] text-[13.5px] font-semibold text-[var(--mu)] hover:border-[var(--rd)]/45 hover:text-[var(--rd)]"
          >
            <Trash2 className="h-[15px] w-[15px]" />
            Remove
          </button>
        )}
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
        className={`flex max-h-[92vh] w-full max-w-[560px] flex-col rounded-t-[20px] border border-[var(--bd)] bg-[var(--s)] lg:h-full lg:max-h-full lg:w-[520px] lg:max-w-[90vw] lg:rounded-none lg:rounded-l-[20px] lg:border-y-0 lg:border-r-0 ${
          closing ? 'anim-sheet-down' : 'anim-sheet-up'
        }`}
        style={{ boxShadow: 'var(--sh-menu)' }}
      >
        {/* Drag handle (mobile) */}
        <div
          aria-hidden="true"
          className="mx-auto mt-[10px] mb-[2px] h-[4px] w-[36px] shrink-0 rounded-full bg-[var(--bd-strong)] lg:hidden"
        />

        {/* Pinned Header */}
        <div className="shrink-0 border-b border-[var(--bd)] px-[20px] pt-[12px] pb-[14px] lg:pt-[20px]">
          <div className="flex items-start justify-between gap-[12px]">
            <div className="min-w-0 flex-1">
              <h2 className="font-display line-clamp-2 text-[19px] font-bold leading-[1.26] text-[var(--tx)] [overflow-wrap:anywhere] sm:text-[21px]">
                {item.st === 'busy'
                  ? 'Preparing application'
                  : item.st === 'need' || item.st === 'new'
                    ? 'A few details first'
                    : item.title}
              </h2>
              <p className="m-0 mt-[3px] truncate text-[13px] text-[var(--mu)]">
                {item.st === 'done'
                  ? `${item.provider} · Submitted`
                  : item.provider || item.title}
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close"
              className="flex h-[36px] w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-[9px] border-0 bg-transparent text-[var(--mu)] transition-colors hover:bg-[var(--s2)] hover:text-[var(--tx)]"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
          </div>

          {/* Calm 2-Tab Switcher for Ready/Done Apps */}
          {isReadyOrDone && (
            <div className="mt-[13px] grid grid-cols-2 gap-[4px] rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] p-[3px]">
              {(
                [
                  ['apply', 'Apply'],
                  ['copy', 'Copy sheet'],
                ] as const
              ).map(([tabKey, label]) => {
                const active = activeTab === tabKey;
                return (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setActiveTab(tabKey)}
                    className={`inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-[5px] rounded-[7px] border-0 px-[10px] text-[13px] font-semibold whitespace-nowrap transition-all ${
                      active
                        ? 'bg-[var(--s)] text-[var(--pr)] shadow-sm'
                        : 'bg-transparent text-[var(--mu)] hover:text-[var(--tx)]'
                    }`}
                  >
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="vigil-scroll min-h-0 flex-1 overflow-y-auto px-[20px] pt-[16px] pb-[20px]">
          {renderBody()}
        </div>

        {/* Sticky Bottom Action Bar */}
        {renderFooter() && (
          <div className="pb-safe-sheet shrink-0 border-t border-[var(--bd)] bg-[var(--s)] px-[20px] pt-[12px]">
            {renderFooter()}
          </div>
        )}
      </div>
    </div>
  );
}
