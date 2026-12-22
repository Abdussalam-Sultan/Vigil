import { useEffect, useState } from 'react';
import { CalendarClock, Download, Play, X } from 'lucide-react';
import { PREP_STEPS, PROFILE_FIELDS } from '../../constants/vigil';
import type {
  AutomationJobSummary,
  AutomationMode,
  DocumentRecord,
  Opportunity,
  VigilState,
} from '../../types/vigil';
import { daysUntil, isSafeHttpsUrl, missingRequirements, uid } from '../../utils/vigil';
import { ClearableInput } from '../ui/ClearableInput';
import { CopyButton } from '../ui/CopyButton';

interface ApplicationSheetProps {
  item: Opportunity | null;
  state: VigilState;
  scheduledJob: AutomationJobSummary | null;
  githubDispatchConfigured: boolean;
  onScheduleJob: (item: Opportunity, scheduledForIso: string, mode: AutomationMode) => Promise<void>;
  onCancelJob: (jobId: string) => Promise<void>;
  onDispatchJob: (jobId: string) => Promise<void>;
  onClose: () => void;
  onPrepare: (
    item: Opportunity,
    answers: Record<string, { label: string; value: string }>,
    files: DocumentRecord[],
    extra: { label: string; value: string } | null,
    saveToProfile: boolean
  ) => void;
  onUpdateStatement: (id: string, value: string) => void;
  onRegenerate: (id: string) => void;
  onMarkSubmitted: (id: string) => void;
  onRestore: (id: string) => void;
  onRemove: (id: string) => void;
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
    <div className="mt-[8px] rounded-[16px] bg-[var(--bg)] px-[14px] py-[12px]">
      <div className="mb-[4px] flex items-center justify-between gap-[8px] text-[12.5px] text-[var(--mu)]">
        <span>{label}</span>
        <CopyButton value={value} onError={onCopyError} />
      </div>
      <div className="whitespace-pre-wrap text-[14.5px] text-[var(--tx)] [overflow-wrap:anywhere]">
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

const JOB_STATUS_LABELS: Record<AutomationJobSummary['status'], string> = {
  scheduled: 'Scheduled',
  running: 'Running…',
  ready_for_review: 'Ready to review',
  action_needed: 'Action needed',
  completed: 'Done',
  cancelled: 'Cancelled',
  error: 'Failed',
};

export function ApplicationSheet({
  item,
  state,
  scheduledJob,
  githubDispatchConfigured,
  onScheduleJob,
  onCancelJob,
  onDispatchJob,
  onClose,
  onPrepare,
  onUpdateStatement,
  onRegenerate,
  onMarkSubmitted,
  onRestore,
  onRemove,
  onNotify,
}: ApplicationSheetProps) {
  const [closing, setClosing] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, File>>({});
  const [extraLabel, setExtraLabel] = useState('');
  const [extraValue, setExtraValue] = useState('');
  const [saveToProfile, setSaveToProfile] = useState(true);
  const [scheduleInput, setScheduleInput] = useState('');
  const [scheduleMode, setScheduleMode] = useState<AutomationMode>('fill_and_review');
  const [scheduleBusy, setScheduleBusy] = useState(false);

  useEffect(() => {
    setAnswers({});
    setFiles({});
    setExtraLabel('');
    setExtraValue('');
    setSaveToProfile(true);
    setClosing(false);
    setScheduleBusy(false);
    if (item) {
      setScheduleInput(
        scheduledJob && scheduledJob.status !== 'cancelled'
          ? toLocalDateTimeValue(new Date(scheduledJob.scheduledFor))
          : toLocalDateTimeValue(defaultScheduleDate(item.deadline))
      );
      setScheduleMode(scheduledJob?.mode || 'fill_and_review');
    }
  }, [item?.id, scheduledJob?.id, scheduledJob?.scheduledFor]);

  useEffect(() => {
    if (!item) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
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

  const handlePrepareSubmit = () => {
    const collectedAnswers: Record<string, { label: string; value: string }> = {};
    missing.forEach((req) => {
      if (req.t !== 'file') {
        const val = (answers[req.k] || '').trim();
        if (val) {
          collectedAnswers[req.k] = { label: req.l, value: val };
        }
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

    onPrepare(item, collectedAnswers, collectedFiles, extra, saveToProfile);
  };

  const renderContent = () => {
    if (item.st === 'need' || item.st === 'new') {
      return (
        <>
          <h2 className="font-display text-[24px] font-bold text-[var(--tx)]">
            {missing.length > 0 ? 'A few details first' : 'Ready to go'}
          </h2>
          <p className="mt-[4px] mb-[14px] text-[15px] text-[var(--mu)]">
            {item.title}
            {missing.length > 0
              ? ` asks for ${missing.length} thing${missing.length > 1 ? 's' : ''} Vigil doesn’t have. Leave any blank to skip it.`
              : ' has everything it needs.'}
          </p>

          {missing.map((req) => (
            <div key={req.k}>
              <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
                {req.l}
              </label>
              {req.t === 'file' ? (
                <input
                  type="file"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setFiles((prev) => ({ ...prev, [req.k]: file }));
                    }
                  }}
                  className="w-full rounded-[14px] border-[1.5px] border-transparent bg-[var(--bg)] px-[14px] py-[11px] text-[15px] text-[var(--tx)] transition-colors focus:border-[var(--pr)] focus:bg-[var(--s)] focus:outline-none"
                />
              ) : (
                <ClearableInput
                  multiline={req.t === 'textarea'}
                  value={answers[req.k] || ''}
                  onChange={(val) =>
                    setAnswers((prev) => ({ ...prev, [req.k]: val }))
                  }
                />
              )}
            </div>
          ))}

          <details className="mt-[12px]">
            <summary className="cursor-pointer py-[8px] text-[14.5px] font-semibold text-[var(--pr)]">
              + Add another detail
            </summary>
            <ClearableInput
              value={extraLabel}
              onChange={setExtraLabel}
              placeholder="Field name"
            />
            <div className="mt-[8px]">
              <ClearableInput
                value={extraValue}
                onChange={setExtraValue}
                placeholder="Value"
              />
            </div>
          </details>

          <label className="mt-[16px] flex cursor-pointer items-center gap-[10px] text-[14.5px] font-medium text-[var(--tx)]">
            <input
              type="checkbox"
              checked={saveToProfile}
              onChange={(e) => setSaveToProfile(e.target.checked)}
              className="h-[20px] w-[20px] accent-[var(--pr)] cursor-pointer"
            />
            <span>Save these to my profile for next time</span>
          </label>

          <div className="mt-[18px] flex gap-[10px]">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 cursor-pointer rounded-[16px] border-[1.5px] border-[var(--bd)] bg-transparent p-[15px] text-center text-[16px] font-semibold text-[var(--tx)] transition-all duration-150 hover:bg-[var(--s2)] active:scale-[0.97]"
            >
              Later
            </button>
            <button
              type="button"
              onClick={handlePrepareSubmit}
              className="flex-[2] cursor-pointer rounded-[16px] border-0 bg-[var(--pr)] p-[15px] text-center text-[16px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.97]"
            >
              Prepare application
            </button>
          </div>
        </>
      );
    }

    if (item.st === 'busy') {
      const currentStep = item.stp ?? 0;
      return (
        <>
          <h2 className="font-display text-[24px] font-bold text-[var(--tx)]">
            Preparing your application
          </h2>
          <div className="mt-[14px]">
            {PREP_STEPS.map((label, idx) => {
              const isReached = idx <= currentStep;
              const isDone = idx < currentStep;
              return (
                <div
                  key={label}
                  className={`flex items-center gap-[10px] py-[9px] text-[15px] transition-colors duration-300 ${
                    isReached ? 'text-[var(--tx)] font-medium' : 'text-[var(--mu)]'
                  }`}
                >
                  <i
                    className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-bold not-italic transition-all duration-300 ${
                      isDone
                        ? 'border-[var(--pr)] bg-[var(--pr)] text-[var(--pt)]'
                        : isReached
                          ? 'border-[var(--pr)] bg-[var(--pl)] text-[var(--pr)] anim-ring-pulse'
                          : 'border-[var(--bd)]'
                    }`}
                  >
                    {isDone ? '✓' : ''}
                  </i>
                  <span>{label}</span>
                </div>
              );
            })}
          </div>
        </>
      );
    }

    if (item.st === 'ready' || item.st === 'done') {
      const pack = item.pack || { statement: '', answers: [], checklist: [] };
      const details: [string, string][] = [
        ...PROFILE_FIELDS.map(
          (f): [string, string] => [f.label, state.p[f.key] || '']
        ),
        ...state.extra.map((x): [string, string] => [x.l, x.v]),
        ...Object.entries(item.ans || {}).map(([k, v]): [string, string] => [
          item.req.find((r) => r.k === k)?.l || k,
          v,
        ]),
      ].filter((pair) => Boolean(pair[1]));

      const allCopyText = [
        pack.statement,
        ...(pack.answers || []).map((a) => `${a.q}\n${a.a}`),
      ]
        .filter(Boolean)
        .join('\n\n');

      return (
        <>
          <h2 className="font-display text-[24px] font-bold text-[var(--tx)]">
            {item.title}
          </h2>
          <p className="mt-[4px] mb-[12px] text-[15px] text-[var(--mu)]">
            {item.st === 'done'
              ? 'Submitted.'
              : 'Review, then copy each field into the application.'}
          </p>

          {/* Editable Statement */}
          <div className="mt-[8px] rounded-[16px] bg-[var(--bg)] px-[14px] py-[12px]">
            <div className="mb-[6px] flex items-center justify-between gap-[8px] text-[12.5px] text-[var(--mu)]">
              <span>Statement (editable)</span>
              <CopyButton value={pack.statement} onError={handleCopyError} />
            </div>
            <ClearableInput
              multiline
              minHeight={220}
              value={pack.statement}
              onChange={(val) => onUpdateStatement(item.id, val)}
              className="bg-[var(--s)]"
              ariaLabel="Statement"
            />
          </div>

          {/* Short-Answer Fields */}
          {(pack.answers || []).map((ans, idx) => (
            <CopyFieldRow
              key={`${ans.q}-${idx}`}
              label={ans.q}
              value={ans.a}
              onCopyError={handleCopyError}
            />
          ))}

          {/* Attachment Checklist */}
          {(pack.checklist || []).length > 0 && (
            <>
              <div className="mx-[4px] mt-[20px] mb-[8px] text-[13px] font-semibold text-[var(--mu)]">
                Attach these
              </div>
              {pack.checklist.map((doc, idx) => (
                <div
                  key={`${doc}-${idx}`}
                  className="mt-[8px] flex items-center gap-[8px] rounded-[14px] bg-[var(--bg)] px-[14px] py-[10px] text-[14px] text-[var(--tx)]"
                >
                  <span className="flex-1 [overflow-wrap:anywhere]">{doc}</span>
                </div>
              ))}
            </>
          )}

          {/* One-Tap Personal Details */}
          <details open className="mt-[14px]">
            <summary className="cursor-pointer py-[8px] text-[14.5px] font-semibold text-[var(--pr)]">
              Your details, one tap each
            </summary>
            {details.map(([label, val], idx) => (
              <CopyFieldRow
                key={`${label}-${idx}`}
                label={label}
                value={val}
                onCopyError={handleCopyError}
              />
            ))}
          </details>

          {/* Mobile-First Scheduled Playwright Run Card */}
          {item.st === 'ready' && isSafeHttpsUrl(item.url) && (
            <div className="mt-[18px] rounded-[18px] bg-[var(--bg)] p-[14px]">
              <div className="mb-[8px] flex items-center justify-between gap-[8px]">
                <div className="flex items-center gap-[8px] text-[14px] font-semibold text-[var(--tx)]">
                  <CalendarClock className="h-[17px] w-[17px] text-[var(--pr)]" />
                  <span>Scheduled run (GitHub Actions)</span>
                </div>
                {scheduledJob && scheduledJob.status !== 'cancelled' && (
                  <span
                    className="rounded-full px-[9px] py-[2px] text-[11.5px] font-semibold whitespace-nowrap"
                    style={{
                      backgroundColor:
                        scheduledJob.status === 'ready_for_review'
                          ? 'var(--pl)'
                          : scheduledJob.status === 'action_needed' || scheduledJob.status === 'error'
                            ? 'var(--warn-bg)'
                            : 'var(--s2)',
                      color:
                        scheduledJob.status === 'ready_for_review'
                          ? 'var(--pr)'
                          : scheduledJob.status === 'action_needed' || scheduledJob.status === 'error'
                            ? 'var(--warn-tx)'
                            : 'var(--tx)',
                    }}
                  >
                    {JOB_STATUS_LABELS[scheduledJob.status]}
                  </span>
                )}
              </div>

              {scheduledJob && scheduledJob.status !== 'cancelled' && (
                <div className="mb-[10px] rounded-[14px] bg-[var(--s)] p-[11px] text-[13px] text-[var(--mu)]">
                  <div className="font-medium text-[var(--tx)]">
                    {new Date(scheduledJob.scheduledFor).toLocaleString([], {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {' · '}
                    {scheduledJob.mode === 'fill_and_review'
                      ? 'Fill & pause'
                      : 'Pre-flight check'}
                  </div>
                  {scheduledJob.report?.summary && (
                    <p className="m-0 mt-[4px] text-[12.5px] text-[var(--tx)]/85">
                      {scheduledJob.report.summary}
                    </p>
                  )}
                  <div className="mt-[9px] flex flex-wrap gap-[8px]">
                    <button
                      type="button"
                      disabled={scheduleBusy || scheduledJob.status === 'running'}
                      onClick={async () => {
                        setScheduleBusy(true);
                        try {
                          await onDispatchJob(scheduledJob.id);
                        } finally {
                          setScheduleBusy(false);
                        }
                      }}
                      className="inline-flex min-h-[38px] cursor-pointer items-center gap-[6px] rounded-[11px] border-0 bg-[var(--pl)] px-[12px] py-[7px] text-[12.5px] font-semibold text-[var(--pr)] active:scale-[0.97] disabled:opacity-50"
                    >
                      <Play className="h-[13px] w-[13px]" />
                      {githubDispatchConfigured ? 'Run now' : 'Queue next'}
                    </button>
                    {scheduledJob.report?.artifactRunUrl &&
                      isSafeHttpsUrl(scheduledJob.report.artifactRunUrl) && (
                        <a
                          href={scheduledJob.report.artifactRunUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[38px] items-center rounded-[11px] bg-[var(--s2)] px-[12px] py-[7px] text-[12.5px] font-semibold text-[var(--tx)] no-underline active:scale-[0.97]"
                        >
                          View screenshot
                        </a>
                      )}
                    <button
                      type="button"
                      disabled={scheduleBusy}
                      onClick={async () => {
                        setScheduleBusy(true);
                        try {
                          await onCancelJob(scheduledJob.id);
                        } finally {
                          setScheduleBusy(false);
                        }
                      }}
                      className="inline-flex min-h-[38px] cursor-pointer items-center gap-[4px] rounded-[11px] border-0 bg-transparent px-[8px] py-[7px] text-[12.5px] font-medium text-[var(--mu)] hover:text-[var(--rd)]"
                    >
                      <X className="h-[13px] w-[13px]" />
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <p className="m-0 mb-[10px] text-[12.5px] text-[var(--mu)]">
                Runs on GitHub Actions at your chosen time, captures a review screenshot, and pauses before Submit so you stay in control on mobile.
              </p>

              {/* Quick Thumb Presets */}
              <div className="mb-[10px] grid grid-cols-2 gap-[6px]">
                {(
                  [
                    {
                      label: 'In 1 hour',
                      getDate: () => new Date(Date.now() + 3600_000),
                    },
                    {
                      label: 'Tomorrow 9 AM',
                      getDate: () => {
                        const dt = new Date();
                        dt.setDate(dt.getDate() + 1);
                        dt.setHours(9, 0, 0, 0);
                        return dt;
                      },
                    },
                    ...(daysUntil(item.deadline) !== null && (daysUntil(item.deadline) ?? 0) >= 3
                      ? [
                          {
                            label: '48h before deadline',
                            getDate: () => {
                              const dt = new Date(item.deadline);
                              dt.setDate(dt.getDate() - 2);
                              dt.setHours(9, 0, 0, 0);
                              return dt;
                            },
                          },
                        ]
                      : []),
                    ...(daysUntil(item.deadline) !== null && (daysUntil(item.deadline) ?? 0) >= 8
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
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setScheduleInput(toLocalDateTimeValue(preset.getDate()))}
                    className="min-h-[40px] cursor-pointer rounded-[12px] border border-[var(--bd)] bg-[var(--s)] px-[10px] py-[8px] text-[12.5px] font-semibold text-[var(--tx)] transition-colors hover:border-[var(--pr)]/60 active:scale-[0.97]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <input
                type="datetime-local"
                value={scheduleInput}
                onChange={(e) => setScheduleInput(e.target.value)}
                aria-label="Choose date and time for automated run"
                className="mb-[10px] min-h-[46px] w-full rounded-[14px] border-[1.5px] border-transparent bg-[var(--s)] px-[12px] py-[10px] text-[15px] text-[var(--tx)] focus:border-[var(--pr)] focus:outline-none"
              />

              <div className="mb-[10px] grid grid-cols-2 gap-[4px] rounded-[12px] bg-[var(--s)] p-[4px]">
                {(
                  [
                    ['fill_and_review', 'Fill & pause'],
                    ['preflight_check', 'Pre-flight check'],
                  ] as const
                ).map(([modeKey, label]) => {
                  const active = scheduleMode === modeKey;
                  return (
                    <button
                      key={modeKey}
                      type="button"
                      onClick={() => setScheduleMode(modeKey)}
                      className={`min-h-[38px] cursor-pointer rounded-[9px] border-0 px-[8px] py-[6px] text-[12.5px] font-semibold transition-all ${
                        active
                          ? 'bg-[var(--pl)] text-[var(--pr)]'
                          : 'bg-transparent text-[var(--mu)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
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
                  } finally {
                    setScheduleBusy(false);
                  }
                }}
                className="min-h-[46px] w-full cursor-pointer rounded-[14px] border-0 bg-[var(--pr)] px-[14px] py-[12px] text-[14.5px] font-semibold text-[var(--pt)] transition-all active:scale-[0.97] disabled:opacity-50"
              >
                {scheduleBusy
                  ? 'Saving schedule…'
                  : scheduledJob && scheduledJob.status !== 'cancelled'
                    ? 'Update schedule'
                    : 'Schedule run'}
              </button>

              <details className="mt-[10px]">
                <summary className="cursor-pointer py-[4px] text-[12.5px] font-medium text-[var(--mu)] hover:text-[var(--tx)]">
                  Desktop assisted autofill pack
                </summary>
                <button
                  type="button"
                  onClick={() => {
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
                      answers: pack.answers || [],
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
                    onNotify('Autofill pack downloaded for desktop Playwright.');
                  }}
                  className="mt-[6px] inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-[8px] rounded-[12px] border border-[var(--bd)] bg-[var(--s)] px-[12px] py-[8px] text-[13px] font-semibold text-[var(--tx)] active:scale-[0.97]"
                >
                  <Download className="h-[15px] w-[15px]" />
                  Download autofill pack (.json)
                </button>
              </details>
            </div>
          )}

          {/* Action Rows */}
          <div className="mt-[16px] flex gap-[10px]">
            {isSafeHttpsUrl(item.url) && (
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-[2] cursor-pointer rounded-[16px] border-0 bg-[var(--pr)] p-[15px] text-center text-[16px] font-semibold text-[var(--pt)] no-underline transition-all duration-150 hover:opacity-95 active:scale-[0.97]"
              >
                Open official page
              </a>
            )}
            <button
              type="button"
              onClick={() => onRegenerate(item.id)}
              className="flex-1 cursor-pointer rounded-[16px] border-0 bg-[var(--s2)] p-[15px] text-center text-[16px] font-semibold text-[var(--tx)] transition-all duration-150 hover:opacity-90 active:scale-[0.97]"
            >
              Rewrite
            </button>
          </div>

          <div className="mt-[10px] flex gap-[10px]">
            {item.st === 'ready' ? (
              <button
                type="button"
                onClick={() => onMarkSubmitted(item.id)}
                className="flex-1 cursor-pointer rounded-[16px] border-0 bg-[var(--pr)] p-[15px] text-center text-[16px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.97]"
              >
                I’ve submitted it
              </button>
            ) : (
              <CopyButton
                value={allCopyText}
                onError={handleCopyError}
                label="Copy everything"
                copiedLabel="Copied ✓"
                className="w-full cursor-pointer rounded-[16px] border-0 bg-[var(--s2)] p-[15px] text-center text-[16px] font-semibold text-[var(--tx)] transition-all duration-150 hover:opacity-90 active:scale-[0.97]"
              />
            )}
          </div>

          <div className="mt-[12px] flex items-center gap-[10px]">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 cursor-pointer rounded-[16px] border-[1.5px] border-[var(--bd)] bg-transparent p-[14px] text-center text-[15px] font-semibold text-[var(--tx)] transition-all duration-150 hover:bg-[var(--s2)] active:scale-[0.97]"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              className="cursor-pointer border-0 bg-transparent px-[12px] py-[8px] text-[13px] text-[var(--mu)] underline hover:text-[var(--rd)]"
            >
              Remove
            </button>
          </div>
        </>
      );
    }

    // Skipped state
    return (
      <>
        <h2 className="font-display text-[24px] font-bold text-[var(--tx)]">
          {item.title}
        </h2>
        <p className="mt-[4px] mb-[16px] text-[15px] text-[var(--mu)]">
          You skipped this one.
        </p>
        <div className="mt-[16px] flex gap-[10px]">
          <button
            type="button"
            onClick={() => onRestore(item.id)}
            className="flex-1 cursor-pointer rounded-[16px] border-0 bg-[var(--pr)] p-[15px] text-center text-[16px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.97]"
          >
            Move back to Today
          </button>
        </div>
        <div className="mt-[12px] flex items-center gap-[10px]">
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 cursor-pointer rounded-[16px] border-[1.5px] border-[var(--bd)] bg-transparent p-[14px] text-center text-[15px] font-semibold text-[var(--tx)] transition-all duration-150 hover:bg-[var(--s2)] active:scale-[0.97]"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            className="cursor-pointer border-0 bg-transparent px-[12px] py-[8px] text-[13px] text-[var(--mu)] underline hover:text-[var(--rd)]"
          >
            Remove
          </button>
        </div>
      </>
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
        className={`vigil-scroll pb-safe-sheet max-h-[92vh] w-full max-w-[560px] overflow-y-auto rounded-t-[28px] bg-[var(--s)] px-[18px] pt-[14px] lg:h-full lg:max-h-full lg:w-[540px] lg:max-w-[90vw] lg:rounded-none lg:rounded-l-[28px] lg:px-[24px] lg:pt-[24px] ${
          closing ? 'anim-sheet-down' : 'anim-sheet-up'
        }`}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-[14px] h-[4px] w-[40px] rounded-[9px] bg-[var(--bd)] lg:hidden"
        />
        {renderContent()}
      </div>
    </div>
  );
}
