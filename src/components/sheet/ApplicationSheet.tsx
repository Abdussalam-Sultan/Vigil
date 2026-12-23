import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  Check,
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
  getFieldChoices,
  getMatchingDocs,
  isSafeHttpsUrl,
  missingRequirements,
  resolveProfileForItem,
  uid,
} from '../../utils/vigil';
import { ClearableInput } from '../ui/ClearableInput';
import { CustomSelect } from '../ui/CustomSelect';
import { CopyButton } from '../ui/CopyButton';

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

type SheetTab = 'draft' | 'details' | 'schedule';

interface ApplicationSheetProps {
  item: Opportunity | null;
  state: VigilState;
  scheduledJob: AutomationJobSummary | null;
  githubDispatchConfigured: boolean;
  autoRunWhenReady: boolean;
  onToggleAutoRun: (enabled: boolean) => void;
  onRunAutomationNow: (item: Opportunity) => Promise<void>;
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
    <div className="rounded-[14px] bg-[var(--bg)] px-[14px] py-[12px]">
      <div className="mb-[4px] flex items-center justify-between gap-[8px] text-[12px] font-medium text-[var(--mu)]">
        <span className="truncate">{label}</span>
        <CopyButton value={value} onError={onCopyError} />
      </div>
      <div className="whitespace-pre-wrap text-[14.5px] leading-[1.45] text-[var(--tx)] [overflow-wrap:anywhere]">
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
  ready_for_review: 'Review ready',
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
  autoRunWhenReady,
  onToggleAutoRun,
  onRunAutomationNow,
  onInspectForm,
  onScanFieldsWithPlaywright,
  onReopenDetails,
  onScheduleJob,
  onCancelJob,
  onDispatchJob,
  onClose,
  onPrepare,
  onUpdateStatement,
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
  const [activeTab, setActiveTab] = useState<SheetTab>('draft');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, File>>({});
  const [extraLabel, setExtraLabel] = useState('');
  const [extraValue, setExtraValue] = useState('');
  const [saveToProfile, setSaveToProfile] = useState(true);
  const [scheduleInput, setScheduleInput] = useState('');
  const [scheduleMode, setScheduleMode] = useState<AutomationMode>('fill_and_review');
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [inspectBusy, setInspectBusy] = useState(false);
  const [customEntryKeys, setCustomEntryKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setAnswers({});
    setFiles({});
    setExtraLabel('');
    setExtraValue('');
    setSaveToProfile(true);
    setClosing(false);
    setScheduleBusy(false);
    setCustomEntryKeys({});
    setActiveTab('draft');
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

  const renderVariantPickers = () => {
    if (multiOptionFields.length === 0 && multiDocReqs.length === 0) return null;
    return (
      <div className="mb-[14px] rounded-[14px] bg-[var(--bg)] p-[13px]">
        <div className="mb-[10px] text-[12px] font-semibold text-[var(--mu)]">
          Use for this application
        </div>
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

  const allCopyText = [
    pack.statement,
    ...(pack.answers || []).map((a) => `${a.q}\n${a.a}`),
  ]
    .filter(Boolean)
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

  const renderBody = () => {
    if (item.st === 'need' || item.st === 'new') {
      return (
        <div>
          {/* Live real-form inspection bar */}
          {isSafeHttpsUrl(item.url) && (
            <div className="mb-[14px] rounded-[14px] bg-[var(--bg)] px-[13px] py-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-[8px]">
                <span className="min-w-0 flex-1 text-[12.5px] leading-[1.4] text-[var(--mu)]">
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
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-[5px] rounded-[9px] border border-[var(--bd)] bg-[var(--s)] px-[10px] text-[12px] font-semibold text-[var(--tx)] disabled:opacity-50"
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
                      className="inline-flex min-h-[34px] cursor-pointer items-center gap-[5px] rounded-[9px] border-0 bg-[var(--pl)] px-[10px] text-[12px] font-semibold text-[var(--pr)] disabled:opacity-50"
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

          <p className="mt-0 mb-[16px] text-[14.5px] leading-[1.5] text-[var(--mu)]">
            {missing.length > 0
              ? `Add ${missing.length} detail${missing.length === 1 ? '' : 's'} so Vigil can prepare and auto-fill this application.`
              : item.req.length > 0
                ? 'You already have everything needed to generate a draft.'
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
                  <label className="mb-[5px] flex items-center justify-between gap-[8px] text-[13px] font-medium text-[var(--mu)]">
                    <span className="min-w-0 truncate">
                      {req.l}
                      {req.required && (
                        <span className="ml-[3px] text-[var(--rd)]" aria-label="required">
                          *
                        </span>
                      )}
                    </span>
                    {req.t === 'file' && (
                      <span className="shrink-0 text-[11.5px] font-normal text-[var(--mu)]">
                        File upload
                      </span>
                    )}
                    {req.t === 'url' && (
                      <span className="shrink-0 text-[11.5px] font-normal text-[var(--mu)]">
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
                        value={useCustomEntry ? '__custom__' : answers[req.k] || savedFieldChoices[0].value}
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

          <div className="mt-[14px]">{renderVariantPickers()}</div>

          <details className="mt-[14px]">
            <summary className="cursor-pointer py-[8px] text-[14px] font-semibold text-[var(--pr)]">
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

          <label className="mt-[16px] flex min-h-[44px] cursor-pointer items-center gap-[10px] text-[14px] font-medium text-[var(--tx)]">
            <input
              type="checkbox"
              checked={saveToProfile}
              onChange={(e) => setSaveToProfile(e.target.checked)}
              className="h-[20px] w-[20px] cursor-pointer accent-[var(--pr)]"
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
          <p className="mt-0 mb-[16px] text-[14.5px] text-[var(--mu)]">
            Drafting your tailored statement and checking every requirement.
          </p>
          <div className="flex flex-col gap-[4px]">
            {PREP_STEPS.map((label, idx) => {
              const isReached = idx <= currentStep;
              const isDone = idx < currentStep;
              return (
                <div
                  key={label}
                  className={`flex items-center gap-[12px] py-[10px] text-[15px] transition-colors duration-300 ${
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
      if (activeTab === 'draft') {
        const hasActiveJob = Boolean(scheduledJob && scheduledJob.status !== 'cancelled');
        return (
          <div className="flex flex-col gap-[14px]">
            {/* One-tap Playwright auto-fill status bar right where users land */}
            {item.st === 'ready' && (
              <div className="rounded-[16px] bg-[var(--bg)] p-[13px]">
                <div className="flex items-start justify-between gap-[10px]">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-semibold text-[var(--tx)]">
                      {!hasActiveJob
                        ? 'Auto-fill on the portal'
                        : scheduledJob?.status === 'running'
                          ? 'Playwright is filling this form…'
                          : scheduledJob?.status === 'ready_for_review'
                            ? `Filled ${scheduledJob.report?.filledCount || 0} field${scheduledJob.report?.filledCount === 1 ? '' : 's'} — review to submit`
                            : scheduledJob?.status === 'action_needed'
                              ? 'Portal needs your sign-in or check'
                              : scheduledJob?.status === 'error'
                                ? 'Playwright hit a snag'
                                : scheduledJob?.status === 'completed'
                                  ? 'Submitted'
                                  : 'Queued to fill automatically'}
                    </div>
                    <p className="m-0 mt-[2px] text-[12.5px] leading-[1.4] text-[var(--mu)]">
                      {scheduledJob?.report?.summary ||
                        (hasActiveJob
                          ? 'We’ll alert you as soon as this finishes or needs help.'
                          : 'Opens the official form, fills matching answers, saves a screenshot, and pauses before Submit.')}
                    </p>
                  </div>
                </div>
                <div className="mt-[10px] flex flex-wrap gap-[8px]">
                  {(scheduledJob?.report?.missingRequiredFields || []).length > 0 && (
                    <button
                      type="button"
                      onClick={() => onReopenDetails(item.id)}
                      className="inline-flex min-h-[38px] cursor-pointer items-center gap-[6px] whitespace-nowrap rounded-[11px] border-0 bg-[var(--warn-bg)] px-[13px] py-[7px] text-[13px] font-semibold text-[var(--warn-tx)]"
                    >
                      Answer {scheduledJob!.report!.missingRequiredFields!.length} missing
                    </button>
                  )}
                  {(!hasActiveJob ||
                    scheduledJob?.status === 'error' ||
                    scheduledJob?.status === 'action_needed') && (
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
                      className="inline-flex min-h-[38px] cursor-pointer items-center gap-[6px] whitespace-nowrap rounded-[11px] border-0 bg-[var(--pr)] px-[13px] py-[7px] text-[13px] font-semibold text-[var(--pt)] disabled:opacity-50"
                    >
                      <Play className="h-[13px] w-[13px]" />
                      {scheduledJob?.status === 'error'
                        ? 'Retry auto-fill'
                        : 'Fill form now'}
                    </button>
                  )}
                  {hasActiveJob && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('schedule')}
                      className="min-h-[38px] cursor-pointer whitespace-nowrap rounded-[11px] border-0 bg-[var(--s2)] px-[12px] py-[7px] text-[13px] font-semibold text-[var(--tx)]"
                    >
                      View report
                    </button>
                  )}
                  {scheduledJob?.report?.artifactRunUrl &&
                    isSafeHttpsUrl(scheduledJob.report.artifactRunUrl) && (
                      <a
                        href={scheduledJob.report.artifactRunUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] items-center whitespace-nowrap rounded-[11px] bg-[var(--pl)] px-[12px] py-[7px] text-[13px] font-semibold text-[var(--pr)] no-underline"
                      >
                        Screenshot
                      </a>
                    )}
                  {hasActiveJob &&
                    scheduledJob &&
                    scheduledJob.status !== 'completed' && (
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
                        className="min-h-[38px] cursor-pointer whitespace-nowrap rounded-[11px] border-0 bg-transparent px-[10px] py-[7px] text-[13px] font-medium text-[var(--mu)] hover:text-[var(--rd)] disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    )}
                </div>
              </div>
            )}

            <div>
              <div className="mb-[6px] flex items-center justify-between gap-[8px]">
                <span className="text-[13px] font-semibold text-[var(--mu)]">
                  Statement
                </span>
                <div className="flex items-center gap-[6px]">
                  <button
                    type="button"
                    onClick={() => onRegenerate(item.id)}
                    className="inline-flex min-h-[32px] cursor-pointer items-center gap-[4px] rounded-[10px] border-0 bg-[var(--s2)] px-[10px] py-[4px] text-[12px] font-semibold text-[var(--tx)] hover:opacity-90 active:scale-95"
                  >
                    <RotateCcw className="h-[12px] w-[12px]" />
                    Rewrite
                  </button>
                  <CopyButton value={pack.statement} onError={handleCopyError} />
                </div>
              </div>
              <ClearableInput
                multiline
                minHeight={210}
                value={pack.statement}
                onChange={(val) => onUpdateStatement(item.id, val)}
                className="bg-[var(--bg)]"
                ariaLabel="Statement"
              />
            </div>

            {(pack.answers || []).length > 0 && (
              <div className="flex flex-col gap-[8px]">
                <div className="text-[13px] font-semibold text-[var(--mu)]">
                  Short answers
                </div>
                {pack.answers.map((ans, idx) => (
                  <CopyFieldRow
                    key={`${ans.q}-${idx}`}
                    label={ans.q}
                    value={ans.a}
                    onCopyError={handleCopyError}
                  />
                ))}
              </div>
            )}

            {(pack.checklist || []).length > 0 && (
              <div className="border-t border-[var(--bd)] pt-[14px]">
                <div className="mb-[8px] text-[13px] font-semibold text-[var(--mu)]">
                  Documents to attach
                </div>
                <ul className="m-0 flex list-none flex-col gap-[6px] p-0 text-[14px] text-[var(--tx)]">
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

      if (activeTab === 'details') {
        return (
          <div className="flex flex-col gap-[8px]">
            {renderVariantPickers()}
            <p className="m-0 mb-[4px] text-[13.5px] text-[var(--mu)]">
              Tap Copy beside any field to paste into the portal.
            </p>
            {details.map(([label, val], idx) => (
              <CopyFieldRow
                key={`${label}-${idx}`}
                label={label}
                value={val}
                onCopyError={handleCopyError}
              />
            ))}
            {allCopyText && (
              <CopyButton
                value={allCopyText}
                onError={handleCopyError}
                label="Copy statement & answers"
                copiedLabel="Copied ✓"
                className="mt-[8px] min-h-[46px] w-full cursor-pointer rounded-[14px] border-0 bg-[var(--s2)] p-[12px] text-center text-[14.5px] font-semibold text-[var(--tx)]"
              />
            )}
          </div>
        );
      }

      // Schedule Tab
      return (
        <div className="flex flex-col gap-[14px]">
          <p className="m-0 text-[13.5px] leading-[1.5] text-[var(--mu)]">
            Playwright opens the official portal, follows the Apply link if needed, fills matching fields, captures a screenshot, and updates your status here — pausing right before Submit.
          </p>

          <label className="flex min-h-[46px] cursor-pointer items-center justify-between gap-[12px] rounded-[14px] bg-[var(--bg)] px-[14px] py-[10px]">
            <span className="min-w-0">
              <span className="block text-[13.5px] font-semibold text-[var(--tx)]">
                Auto-fill when draft is ready
              </span>
              <span className="block text-[12px] text-[var(--mu)]">
                Start Playwright automatically once all info is complete
              </span>
            </span>
            <input
              type="checkbox"
              checked={autoRunWhenReady}
              onChange={(e) => onToggleAutoRun(e.target.checked)}
              className="h-[20px] w-[20px] shrink-0 cursor-pointer accent-[var(--pr)]"
            />
          </label>

          {scheduledJob && scheduledJob.status !== 'cancelled' && (
            <div className="rounded-[16px] bg-[var(--bg)] p-[14px]">
              <div className="flex items-center justify-between gap-[8px]">
                <span className="text-[14px] font-semibold text-[var(--tx)]">
                  {new Date(scheduledJob.scheduledFor).toLocaleString([], {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <span
                  className={`text-[12px] font-semibold ${
                    scheduledJob.status === 'ready_for_review' ||
                    scheduledJob.status === 'completed'
                      ? 'text-[var(--pr)]'
                      : scheduledJob.status === 'action_needed' || scheduledJob.status === 'error'
                        ? 'text-[var(--warn-tx)]'
                        : 'text-[var(--mu)]'
                  }`}
                >
                  {JOB_STATUS_LABELS[scheduledJob.status]}
                </span>
              </div>

              {/* Clean 3-step live status indicator */}
              <div className="mt-[10px] grid grid-cols-3 gap-[6px]">
                {(
                  [
                    ['Queued', true],
                    [
                      'Filling',
                      scheduledJob.status === 'running' ||
                        scheduledJob.status === 'ready_for_review' ||
                        scheduledJob.status === 'action_needed' ||
                        scheduledJob.status === 'completed',
                    ],
                    [
                      scheduledJob.status === 'completed' ? 'Submitted' : 'Review',
                      scheduledJob.status === 'ready_for_review' ||
                        scheduledJob.status === 'completed',
                    ],
                  ] as const
                ).map(([label, reached]) => (
                  <div key={label}>
                    <div
                      className={`h-[4px] rounded-full transition-colors ${
                        reached ? 'bg-[var(--pr)]' : 'bg-[var(--bd)]'
                      }`}
                    />
                    <span className="mt-[4px] block text-[11px] font-medium text-[var(--mu)]">
                      {label}
                    </span>
                  </div>
                ))}
              </div>

              {scheduledJob.report?.summary && (
                <p className="m-0 mt-[10px] text-[13px] leading-[1.45] text-[var(--tx)]/90">
                  {scheduledJob.report.summary}
                </p>
              )}

              {(scheduledJob.report?.filledFields || []).length > 0 && (
                <div className="mt-[10px] border-t border-[var(--bd)] pt-[10px]">
                  <div className="mb-[5px] text-[11.5px] font-semibold text-[var(--pr)]">
                    Fields filled ({scheduledJob.report!.filledFields.length})
                  </div>
                  <div className="flex flex-wrap gap-[5px]">
                    {scheduledJob.report!.filledFields.map((field, idx) => (
                      <span
                        key={`${field}-${idx}`}
                        className="inline-flex items-center gap-[4px] rounded-[8px] bg-[var(--pl)] px-[8px] py-[3px] text-[12px] font-medium text-[var(--pr)]"
                      >
                        <Check className="h-[11px] w-[11px]" strokeWidth={2.8} />
                        {field}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(scheduledJob.report?.uploadedFiles || []).length > 0 && (
                <div className="mt-[10px] border-t border-[var(--bd)] pt-[10px]">
                  <div className="mb-[5px] text-[11.5px] font-semibold text-[var(--pr)]">
                    Files attached ({scheduledJob.report!.uploadedFiles!.length})
                  </div>
                  <div className="flex flex-wrap gap-[5px]">
                    {scheduledJob.report!.uploadedFiles!.map((fileLabel, idx) => (
                      <span
                        key={`${fileLabel}-${idx}`}
                        className="inline-flex items-center gap-[4px] rounded-[8px] bg-[var(--pl)] px-[8px] py-[3px] text-[12px] font-medium text-[var(--pr)]"
                      >
                        <Check className="h-[11px] w-[11px]" strokeWidth={2.8} />
                        {fileLabel}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(scheduledJob.report?.missingRequiredFields || []).length > 0 && (
                <div className="mt-[10px] border-t border-[var(--bd)] pt-[10px]">
                  <div className="mb-[5px] flex items-center justify-between gap-[8px]">
                    <span className="text-[11.5px] font-semibold text-[var(--warn-tx)]">
                      Required fields still missing ({scheduledJob.report!.missingRequiredFields!.length})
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
                    {scheduledJob.report!.missingRequiredFields!.slice(0, 6).map((f) => (
                      <li key={f.k} className="[overflow-wrap:anywhere]">
                        • {f.l}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(scheduledJob.report?.manualItems || []).length > 0 && (
                <div className="mt-[10px] border-t border-[var(--bd)] pt-[10px]">
                  <div className="mb-[4px] text-[11.5px] font-semibold text-[var(--mu)]">
                    Left for you to finish
                  </div>
                  <ul className="m-0 flex list-none flex-col gap-[3px] p-0 text-[12.5px] text-[var(--mu)]">
                    {scheduledJob.report!.manualItems.slice(0, 6).map((manual, idx) => (
                      <li key={`${manual}-${idx}`} className="[overflow-wrap:anywhere]">
                        • {manual}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-[12px] flex flex-wrap gap-[8px]">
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
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-[6px] rounded-[12px] border-0 bg-[var(--pl)] px-[13px] py-[8px] text-[13px] font-semibold text-[var(--pr)] disabled:opacity-50"
                >
                  <Play className="h-[13px] w-[13px]" />
                  {scheduledJob.status === 'error'
                    ? 'Retry now'
                    : githubDispatchConfigured
                      ? 'Run now'
                      : 'Queue next'}
                </button>
                {scheduledJob.report?.artifactRunUrl &&
                  isSafeHttpsUrl(scheduledJob.report.artifactRunUrl) && (
                    <a
                      href={scheduledJob.report.artifactRunUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[40px] items-center rounded-[12px] bg-[var(--s2)] px-[13px] py-[8px] text-[13px] font-semibold text-[var(--tx)] no-underline"
                    >
                      View screenshot
                    </a>
                  )}
                {scheduledJob.report?.finalUrl &&
                  isSafeHttpsUrl(scheduledJob.report.finalUrl) && (
                    <a
                      href={scheduledJob.report.finalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[40px] items-center gap-[4px] rounded-[12px] bg-[var(--s2)] px-[13px] py-[8px] text-[13px] font-semibold text-[var(--tx)] no-underline"
                    >
                      Open form
                      <ArrowUpRight className="h-[14px] w-[14px]" />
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
                  className="min-h-[40px] cursor-pointer rounded-[12px] border-0 bg-transparent px-[10px] py-[8px] text-[13px] font-medium text-[var(--mu)] hover:text-[var(--rd)]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div>
            <div className="mb-[6px] text-[12.5px] font-semibold text-[var(--mu)]">
              Quick time
            </div>
            <div className="grid grid-cols-2 gap-[8px]">
              {presetOptions.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setScheduleInput(toLocalDateTimeValue(preset.getDate()))}
                  className="min-h-[42px] cursor-pointer rounded-[12px] border border-[var(--bd)] bg-[var(--s)] px-[10px] py-[8px] text-[13px] font-medium text-[var(--tx)] transition-colors hover:border-[var(--pr)] active:scale-[0.97]"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-[5px] block text-[12.5px] font-semibold text-[var(--mu)]">
              Exact date &amp; time
            </label>
            <input
              type="datetime-local"
              value={scheduleInput}
              onChange={(e) => setScheduleInput(e.target.value)}
              aria-label="Choose date and time for automated run"
              className="min-h-[48px] w-full rounded-[14px] border-[1.5px] border-transparent bg-[var(--bg)] px-[14px] py-[10px] text-[16px] text-[var(--tx)] focus:border-[var(--pr)] focus:bg-[var(--s)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-[4px] rounded-[12px] bg-[var(--bg)] p-[4px]">
            {(
              [
                ['fill_and_review', 'Fill & pause'],
                ['scan_fields', 'Scan fields'],
                ['preflight_check', 'Check live'],
              ] as const
            ).map(([modeKey, label]) => (
              <button
                key={modeKey}
                type="button"
                onClick={() => setScheduleMode(modeKey)}
                className={`min-h-[40px] cursor-pointer rounded-[9px] border-0 px-[6px] py-[6px] text-[12.5px] font-semibold whitespace-nowrap transition-all ${
                  scheduleMode === modeKey
                    ? 'bg-[var(--s)] text-[var(--pr)] shadow-sm'
                    : 'bg-transparent text-[var(--mu)]'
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
              } finally {
                setScheduleBusy(false);
              }
            }}
            className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-[8px] rounded-[14px] border-0 bg-[var(--pr)] px-[16px] py-[12px] text-[15px] font-semibold text-[var(--pt)] disabled:opacity-50"
          >
            <CalendarClock className="h-[17px] w-[17px]" />
            {scheduleBusy
              ? 'Saving…'
              : scheduledJob && scheduledJob.status !== 'cancelled'
                ? 'Update schedule'
                : 'Schedule run'}
          </button>

          <button
            type="button"
            onClick={handleDownloadPack}
            className="inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-[7px] rounded-[12px] border border-[var(--bd)] bg-transparent px-[12px] py-[8px] text-[13px] font-medium text-[var(--mu)] hover:bg-[var(--s2)]/60 hover:text-[var(--tx)]"
          >
            <Download className="h-[15px] w-[15px]" />
            Download desktop autofill pack
          </button>
        </div>
      );
    }

    // Skipped state
    return (
      <div className="py-[12px]">
        <p className="m-0 text-[15px] text-[var(--mu)]">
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
            className="min-h-[46px] w-full cursor-pointer rounded-[13px] border border-[var(--bd)] bg-transparent px-[14px] text-[14.5px] font-semibold text-[var(--tx)] transition-colors hover:border-[var(--rd)]/50 hover:text-[var(--rd)]"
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
            className="min-h-[48px] flex-1 cursor-pointer rounded-[13px] border border-[var(--bd)] bg-transparent px-[14px] text-[15px] font-semibold text-[var(--tx)] transition-colors hover:bg-[var(--s2)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handlePrepareSubmit}
            className="min-h-[48px] flex-[2] cursor-pointer rounded-[13px] border-0 bg-[var(--pr)] px-[14px] text-[15px] font-semibold text-[var(--pt)]"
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
            className="flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center rounded-[14px] border-0 bg-[var(--s2)] text-[var(--mu)] hover:text-[var(--rd)]"
          >
            <Trash2 className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => onRestore(item.id)}
            className="min-h-[48px] flex-1 cursor-pointer rounded-[14px] border-0 bg-[var(--pr)] px-[14px] text-[15px] font-semibold text-[var(--pt)]"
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
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-[5px] rounded-[14px] bg-[var(--s2)] px-[14px] text-[14.5px] font-semibold text-[var(--tx)] no-underline"
          >
            Open portal
            <ArrowUpRight className="h-[16px] w-[16px]" />
          </a>
        )}
        {item.st === 'ready' ? (
          <button
            type="button"
            onClick={() => onMarkSubmitted(item.id)}
            className="min-h-[48px] flex-1 cursor-pointer rounded-[14px] border-0 bg-[var(--pr)] px-[14px] text-[14.5px] font-semibold text-[var(--pt)]"
          >
            Mark submitted
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-[6px] rounded-[14px] border-0 bg-[var(--s2)] px-[16px] text-[14px] font-semibold text-[var(--mu)] hover:text-[var(--rd)]"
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
        className={`flex max-h-[92vh] w-full max-w-[560px] flex-col rounded-t-[26px] bg-[var(--s)] lg:h-full lg:max-h-full lg:w-[500px] lg:max-w-[90vw] lg:rounded-none lg:rounded-l-[26px] ${
          closing ? 'anim-sheet-down' : 'anim-sheet-up'
        }`}
      >
        {/* Drag handle (mobile) */}
        <div
          aria-hidden="true"
          className="mx-auto mt-[10px] mb-[2px] h-[4px] w-[36px] shrink-0 rounded-full bg-[var(--bd)] lg:hidden"
        />

        {/* Pinned Header */}
        <div className="shrink-0 px-[20px] pt-[12px] pb-[12px] lg:pt-[20px]">
          <div className="flex items-start justify-between gap-[12px]">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-[20px] font-bold leading-[1.2] text-[var(--tx)] sm:text-[22px]">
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
              className="flex h-[38px] w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-[var(--bg)] text-[var(--mu)] transition-colors hover:bg-[var(--s2)] hover:text-[var(--tx)]"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
          </div>

          {/* Clean 3-Tab Switcher for Ready/Done Apps */}
          {isReadyOrDone && (
            <div className="mt-[14px] grid grid-cols-3 gap-[4px] rounded-[12px] bg-[var(--bg)] p-[4px]">
              {(
                [
                  ['draft', 'Draft'],
                  ['details', 'Details'],
                  ['schedule', 'Schedule'],
                ] as const
              ).map(([tabKey, label]) => {
                const active = activeTab === tabKey;
                const showActiveDot =
                  tabKey === 'schedule' &&
                  Boolean(scheduledJob && scheduledJob.status !== 'cancelled');
                return (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setActiveTab(tabKey)}
                    className={`inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-[5px] rounded-[9px] border-0 px-[6px] py-[6px] text-[13px] font-semibold whitespace-nowrap transition-all ${
                      active
                        ? 'bg-[var(--s)] text-[var(--pr)] shadow-sm'
                        : 'bg-transparent text-[var(--mu)] hover:text-[var(--tx)]'
                    }`}
                  >
                    <span>{label}</span>
                    {showActiveDot && (
                      <span
                        aria-hidden="true"
                        className="h-[6px] w-[6px] shrink-0 rounded-full bg-[var(--pr)]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="vigil-scroll min-h-0 flex-1 overflow-y-auto px-[20px] pb-[20px]">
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
