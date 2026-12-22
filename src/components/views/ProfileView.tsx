import { useRef, useState } from 'react';
import { ChevronDown, Play, RefreshCw, Trash2 } from 'lucide-react';
import {
  CADENCE_OPTIONS,
  DESTINATIONS,
  KINDS,
  LEVELS,
  PROFILE_FIELDS,
} from '../../constants/vigil';
import type {
  AutomationJobSummary,
  AutomationStatusResponse,
  AwardRecord,
  DiscoveryRunLog,
  DiscoverySource,
  EssaySnippet,
  RefereeRecord,
  SearchCadence,
  ThemeMode,
  VigilState,
} from '../../types/vigil';
import {
  formatHostname,
  isSafeHttpsUrl,
  normalizeHttpsUrl,
  profileCompletion,
} from '../../utils/vigil';
import { ChipGroup } from '../ui/ChipGroup';
import { ClearableInput } from '../ui/ClearableInput';
import { CopyButton } from '../ui/CopyButton';
import { Stepper } from '../ui/Stepper';

type ProfileTab = 'details' | 'vault' | 'automation' | 'settings';
type VaultSubTab = 'essays' | 'referees' | 'awards' | 'files';

interface ProfileViewProps {
  state: VigilState;
  runs: DiscoveryRunLog[];
  automation: AutomationStatusResponse | null;
  autoRunWhenReady: boolean;
  onToggleAutoRun: (enabled: boolean) => void;
  onDispatchJob: (jobId: string) => Promise<void>;
  onCancelJob: (jobId: string) => Promise<void>;
  onOpenOpportunity: (opportunityId: string) => void;
  busy: boolean;
  onRunScan: () => void;
  onUpdateProfile: (key: string, value: string) => void;
  onUpdateExtra: (id: string, value: string) => void;
  onAddExtra: (label: string, value: string) => void;
  onDeleteExtra: (id: string) => void;
  onAddEssay: (essay: Omit<EssaySnippet, 'id'>) => void;
  onDeleteEssay: (id: string) => void;
  onAddReferee: (referee: Omit<RefereeRecord, 'id'>) => void;
  onDeleteReferee: (id: string) => void;
  onAddAward: (award: Omit<AwardRecord, 'id'>) => void;
  onDeleteAward: (id: string) => void;
  onToggleSource: (id: string) => void;
  onAddSource: (source: Omit<DiscoverySource, 'id' | 'enabled'>) => void;
  onDeleteSource: (id: string) => void;
  onSetCadence: (cadence: SearchCadence) => void;
  onSetMinMatch: (minMatch: number) => void;
  onAddDocuments: (label: string, files: FileList) => void;
  onDeleteDocument: (id: string) => void;
  onToggleMulti: (field: 'kinds' | 'dest', value: string) => void;
  onSetLevel: (level: string) => void;
  onUpdateQuery: (value: string) => void;
  onSetCap: (cap: number) => void;
  onSetTime: (time: string) => void;
  onToggleNotif: () => void;
  onSetTheme: (theme: ThemeMode) => void;
  onResetAll: () => void;
  onNotify: (message: string) => void;
}

const APPEARANCE_OPTIONS = ['Auto', 'Light', 'Dark'] as const;

const PROFILE_TABS: Array<[ProfileTab, string]> = [
  ['details', 'Details'],
  ['vault', 'Vault'],
  ['automation', 'Automation'],
  ['settings', 'Settings'],
];

const JOB_STATUS_LABELS: Record<AutomationJobSummary['status'], string> = {
  scheduled: 'Scheduled',
  running: 'Running',
  ready_for_review: 'Review ready',
  action_needed: 'Action needed',
  completed: 'Done',
  cancelled: 'Cancelled',
  error: 'Failed',
};

export function ProfileView({
  state,
  runs,
  automation,
  autoRunWhenReady,
  onToggleAutoRun,
  onDispatchJob,
  onCancelJob,
  onOpenOpportunity,
  busy,
  onRunScan,
  onUpdateProfile,
  onUpdateExtra,
  onAddExtra,
  onDeleteExtra,
  onAddEssay,
  onDeleteEssay,
  onAddReferee,
  onDeleteReferee,
  onAddAward,
  onDeleteAward,
  onToggleSource,
  onAddSource,
  onDeleteSource,
  onSetCadence,
  onSetMinMatch,
  onAddDocuments,
  onDeleteDocument,
  onToggleMulti,
  onSetLevel,
  onUpdateQuery,
  onSetCap,
  onSetTime,
  onToggleNotif,
  onSetTheme,
  onResetAll,
  onNotify,
}: ProfileViewProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>('details');
  const [vaultTab, setVaultTab] = useState<VaultSubTab>('essays');
  const [newLabel, setNewLabel] = useState('');
  const [newValue, setNewValue] = useState('');
  const [docName, setDocName] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const [essayTitle, setEssayTitle] = useState('');
  const [essayBody, setEssayBody] = useState('');
  const [refName, setRefName] = useState('');
  const [refRole, setRefRole] = useState('');
  const [refEmail, setRefEmail] = useState('');
  const [refRelation, setRefRelation] = useState('');
  const [awardTitle, setAwardTitle] = useState('');
  const [awardIssuer, setAwardIssuer] = useState('');
  const [awardYear, setAwardYear] = useState('');
  const [awardNote, setAwardNote] = useState('');

  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const completion = profileCompletion(state);
  const themeLabel = state.theme.charAt(0).toUpperCase() + state.theme.slice(1);
  const activeSourcesCount = state.sources.filter((s) => s.enabled).length;
  const visibleJobs = (automation?.jobs || []).filter((j) => j.status !== 'cancelled');
  const activeJobCount = visibleJobs.filter(
    (j) => j.status === 'scheduled' || j.status === 'running'
  ).length;

  const handleAddExtra = () => {
    const l = newLabel.trim();
    const v = newValue.trim();
    if (!l || !v) {
      onNotify('Add both a name and a value.');
      return;
    }
    onAddExtra(l, v);
    setNewLabel('');
    setNewValue('');
  };

  const handleAddEssay = () => {
    const t = essayTitle.trim();
    const b = essayBody.trim();
    if (!t || !b) {
      onNotify('Add both a title and text for your story.');
      return;
    }
    onAddEssay({ title: t, body: b });
    setEssayTitle('');
    setEssayBody('');
  };

  const handleAddReferee = () => {
    const n = refName.trim();
    if (!n) {
      onNotify('Add your referee’s name.');
      return;
    }
    onAddReferee({
      name: n,
      role: refRole.trim(),
      email: refEmail.trim(),
      relation: refRelation.trim(),
    });
    setRefName('');
    setRefRole('');
    setRefEmail('');
    setRefRelation('');
  };

  const handleAddAward = () => {
    const t = awardTitle.trim();
    if (!t) {
      onNotify('Add an award or achievement title.');
      return;
    }
    onAddAward({
      title: t,
      issuer: awardIssuer.trim(),
      year: awardYear.trim(),
      note: awardNote.trim(),
    });
    setAwardTitle('');
    setAwardIssuer('');
    setAwardYear('');
    setAwardNote('');
  };

  const handleAddSource = () => {
    const normalized = normalizeHttpsUrl(sourceUrl);
    if (!normalized) {
      onNotify('Enter a valid source URL.');
      return;
    }
    onAddSource({
      name: sourceName.trim() || formatHostname(normalized),
      url: normalized,
    });
    setSourceName('');
    setSourceUrl('');
  };

  const handleFileChange = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onAddDocuments(docName.trim(), files);
    setDocName('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleReset = () => {
    if (confirmReset) {
      onResetAll();
    } else {
      setConfirmReset(true);
      window.setTimeout(() => setConfirmReset(false), 5000);
    }
  };

  return (
    <div className="anim-fade-up mx-auto max-w-[680px]">
      {/* Calm Profile Header */}
      <div className="vigil-card mb-[14px] rounded-[24px] p-[18px]">
        <div className="flex items-center justify-between gap-[12px]">
          <div className="min-w-0 flex-1">
            <h1 className="font-display truncate text-[24px] font-bold text-[var(--tx)]">
              {state.p.name?.trim() || 'Your profile'}
            </h1>
            <p className="m-0 mt-[2px] truncate text-[13.5px] text-[var(--mu)]">
              {state.p.email?.trim() || 'Saved on this device to pre-fill applications'}
            </p>
          </div>
          <span className="font-display tabular-nums shrink-0 text-[20px] font-bold text-[var(--pr)]">
            {completion}%
          </span>
        </div>
        <div className="mt-[12px] h-[6px] overflow-hidden rounded-full bg-[var(--s2)]">
          <i
            className="block h-full rounded-full bg-[var(--pr)] transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{ width: `${completion}%` }}
          />
        </div>
      </div>

      {/* Clean 4-Tab Segmented Navigation */}
      <div className="mb-[16px] grid grid-cols-4 gap-[4px] rounded-[14px] bg-[var(--s2)]/80 p-[4px]">
        {PROFILE_TABS.map(([key, label]) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`min-h-[40px] cursor-pointer whitespace-nowrap rounded-[10px] border-0 px-[6px] py-[7px] text-[13px] font-semibold transition-all ${
                active
                  ? 'bg-[var(--s)] text-[var(--pr)] shadow-sm'
                  : 'bg-transparent text-[var(--mu)] hover:text-[var(--tx)]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: DETAILS */}
      {activeTab === 'details' && (
        <div className="vigil-card anim-fade-up rounded-[24px] p-[20px]">
          <div className="flex flex-col gap-[14px]">
            {PROFILE_FIELDS.map((field) => (
              <div key={field.key}>
                <label className="mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
                  {field.label}
                </label>
                <ClearableInput
                  type={field.type || 'text'}
                  value={state.p[field.key] || ''}
                  onChange={(v) => onUpdateProfile(field.key, v)}
                />
              </div>
            ))}

            <div>
              <label className="mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
                About you
              </label>
              <ClearableInput
                multiline
                minHeight={96}
                value={state.p.bio || ''}
                onChange={(v) => onUpdateProfile('bio', v)}
                placeholder="Goals, strengths, or background in a few sentences."
              />
            </div>

            {state.extra.map((item) => (
              <div key={item.id}>
                <label className="mb-[5px] flex items-center justify-between text-[13px] font-medium text-[var(--mu)]">
                  <span>{item.l}</span>
                  <button
                    type="button"
                    onClick={() => onDeleteExtra(item.id)}
                    className="min-h-[32px] cursor-pointer border-0 bg-transparent px-[4px] text-[12.5px] font-medium text-[var(--mu)] hover:text-[var(--rd)]"
                  >
                    Remove
                  </button>
                </label>
                <ClearableInput
                  value={item.v}
                  onChange={(v) => onUpdateExtra(item.id, v)}
                />
              </div>
            ))}
          </div>

          <details className="mt-[16px] border-t border-[var(--bd)] pt-[12px]">
            <summary className="flex min-h-[40px] cursor-pointer items-center justify-between text-[14px] font-semibold text-[var(--pr)]">
              <span>+ Add another detail</span>
              <ChevronDown className="h-[16px] w-[16px]" />
            </summary>
            <div className="mt-[8px] flex flex-col gap-[8px]">
              <ClearableInput
                value={newLabel}
                onChange={setNewLabel}
                placeholder="Label, e.g. LinkedIn or GitHub"
              />
              <ClearableInput
                value={newValue}
                onChange={setNewValue}
                placeholder="Value"
              />
              <button
                type="button"
                onClick={handleAddExtra}
                className="min-h-[44px] cursor-pointer rounded-[12px] border-0 bg-[var(--pr)] px-[14px] text-[14px] font-semibold text-[var(--pt)]"
              >
                Save detail
              </button>
            </div>
          </details>
        </div>
      )}

      {/* TAB 2: VAULT (Essays, Referees, Awards, Files) */}
      {activeTab === 'vault' && (
        <div className="vigil-card anim-fade-up rounded-[24px] p-[20px]">
          <div className="mb-[14px] grid grid-cols-4 gap-[4px] rounded-[12px] bg-[var(--bg)] p-[4px]">
            {(
              [
                ['essays', `Essays (${state.essays.length})`],
                ['referees', `Refs (${state.referees.length})`],
                ['awards', `Awards (${state.awards.length})`],
                ['files', `Files (${state.docs.length})`],
              ] as const
            ).map(([key, label]) => {
              const active = vaultTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setVaultTab(key)}
                  className={`tabular-nums min-h-[36px] cursor-pointer whitespace-nowrap rounded-[9px] border-0 px-[4px] py-[6px] text-[12px] font-semibold transition-all ${
                    active
                      ? 'bg-[var(--s)] text-[var(--pr)] shadow-sm'
                      : 'bg-transparent text-[var(--mu)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {vaultTab === 'essays' && (
            <div className="flex flex-col gap-[12px]">
              {state.essays.length === 0 ? (
                <p className="m-0 text-[13.5px] text-[var(--mu)]">
                  Save reusable stories once so Vigil weaves them into future drafts.
                </p>
              ) : (
                state.essays.map((essay) => (
                  <div key={essay.id} className="rounded-[14px] bg-[var(--bg)] p-[13px]">
                    <div className="mb-[4px] flex items-center justify-between gap-[8px]">
                      <b className="truncate text-[14px] font-semibold text-[var(--tx)]">
                        {essay.title}
                      </b>
                      <div className="flex shrink-0 items-center gap-[4px]">
                        <CopyButton
                          value={essay.body}
                          onError={() => onNotify('Copy blocked. Select the text manually.')}
                        />
                        <button
                          type="button"
                          aria-label={`Remove ${essay.title}`}
                          onClick={() => onDeleteEssay(essay.id)}
                          className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent text-[var(--mu)] hover:text-[var(--rd)]"
                        >
                          <Trash2 className="h-[15px] w-[15px]" />
                        </button>
                      </div>
                    </div>
                    <p className="m-0 whitespace-pre-wrap text-[13.5px] leading-[1.45] text-[var(--mu)] [overflow-wrap:anywhere]">
                      {essay.body}
                    </p>
                  </div>
                ))
              )}

              <details open={state.essays.length === 0} className="border-t border-[var(--bd)] pt-[12px]">
                <summary className="flex min-h-[38px] cursor-pointer items-center justify-between text-[14px] font-semibold text-[var(--pr)]">
                  <span>+ Add essay snippet</span>
                  <ChevronDown className="h-[16px] w-[16px]" />
                </summary>
                <div className="mt-[8px] flex flex-col gap-[8px]">
                  <ClearableInput
                    value={essayTitle}
                    onChange={setEssayTitle}
                    placeholder="Title, e.g. Leadership story"
                  />
                  <ClearableInput
                    multiline
                    minHeight={96}
                    value={essayBody}
                    onChange={setEssayBody}
                    placeholder="Write once, reuse across statements."
                  />
                  <button
                    type="button"
                    onClick={handleAddEssay}
                    className="min-h-[44px] cursor-pointer rounded-[12px] border-0 bg-[var(--pr)] text-[14px] font-semibold text-[var(--pt)]"
                  >
                    Save snippet
                  </button>
                </div>
              </details>
            </div>
          )}

          {vaultTab === 'referees' && (
            <div className="flex flex-col gap-[12px]">
              {state.referees.length === 0 ? (
                <p className="m-0 text-[13.5px] text-[var(--mu)]">
                  Keep lecturers and supervisors ready to copy in one tap.
                </p>
              ) : (
                state.referees.map((ref) => (
                  <div
                    key={ref.id}
                    className="flex items-start justify-between gap-[8px] rounded-[14px] bg-[var(--bg)] p-[13px]"
                  >
                    <div className="min-w-0 flex-1">
                      <b className="block truncate text-[14px] font-semibold text-[var(--tx)]">
                        {ref.name}
                      </b>
                      <span className="block text-[12.5px] text-[var(--mu)]">
                        {[ref.role, ref.relation].filter(Boolean).join(' · ') || 'Referee'}
                      </span>
                      {ref.email && (
                        <span className="block truncate text-[13px] text-[var(--tx)]/85">
                          {ref.email}
                        </span>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-[4px]">
                      <CopyButton
                        value={ref.email || ref.name}
                        label={ref.email ? 'Email' : 'Copy'}
                        onError={() => onNotify('Copy blocked. Select the text manually.')}
                      />
                      <button
                        type="button"
                        aria-label={`Remove ${ref.name}`}
                        onClick={() => onDeleteReferee(ref.id)}
                        className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent text-[var(--mu)] hover:text-[var(--rd)]"
                      >
                        <Trash2 className="h-[15px] w-[15px]" />
                      </button>
                    </div>
                  </div>
                ))
              )}

              <details open={state.referees.length === 0} className="border-t border-[var(--bd)] pt-[12px]">
                <summary className="flex min-h-[38px] cursor-pointer items-center justify-between text-[14px] font-semibold text-[var(--pr)]">
                  <span>+ Add referee</span>
                  <ChevronDown className="h-[16px] w-[16px]" />
                </summary>
                <div className="mt-[8px] flex flex-col gap-[8px]">
                  <ClearableInput value={refName} onChange={setRefName} placeholder="Full name" />
                  <div className="grid grid-cols-1 gap-[8px] sm:grid-cols-2">
                    <ClearableInput value={refRole} onChange={setRefRole} placeholder="Role & school" />
                    <ClearableInput value={refRelation} onChange={setRefRelation} placeholder="Relationship" />
                  </div>
                  <ClearableInput type="email" value={refEmail} onChange={setRefEmail} placeholder="Email address" />
                  <button
                    type="button"
                    onClick={handleAddReferee}
                    className="min-h-[44px] cursor-pointer rounded-[12px] border-0 bg-[var(--pr)] text-[14px] font-semibold text-[var(--pt)]"
                  >
                    Save referee
                  </button>
                </div>
              </details>
            </div>
          )}

          {vaultTab === 'awards' && (
            <div className="flex flex-col gap-[12px]">
              {state.awards.length === 0 ? (
                <p className="m-0 text-[13.5px] text-[var(--mu)]">
                  Add honors, Dean’s List mentions, or competition wins.
                </p>
              ) : (
                state.awards.map((award) => (
                  <div
                    key={award.id}
                    className="flex items-start justify-between gap-[8px] rounded-[14px] bg-[var(--bg)] p-[13px]"
                  >
                    <div className="min-w-0 flex-1">
                      <b className="block truncate text-[14px] font-semibold text-[var(--tx)]">
                        {award.title}
                      </b>
                      <span className="block text-[12.5px] text-[var(--mu)]">
                        {[award.issuer, award.year].filter(Boolean).join(' · ')}
                      </span>
                      {award.note && (
                        <p className="m-0 mt-[3px] text-[13px] text-[var(--tx)]/85">{award.note}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${award.title}`}
                      onClick={() => onDeleteAward(award.id)}
                      className="flex h-[32px] w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent text-[var(--mu)] hover:text-[var(--rd)]"
                    >
                      <Trash2 className="h-[15px] w-[15px]" />
                    </button>
                  </div>
                ))
              )}

              <details open={state.awards.length === 0} className="border-t border-[var(--bd)] pt-[12px]">
                <summary className="flex min-h-[38px] cursor-pointer items-center justify-between text-[14px] font-semibold text-[var(--pr)]">
                  <span>+ Add award</span>
                  <ChevronDown className="h-[16px] w-[16px]" />
                </summary>
                <div className="mt-[8px] flex flex-col gap-[8px]">
                  <ClearableInput value={awardTitle} onChange={setAwardTitle} placeholder="Award title" />
                  <div className="grid grid-cols-1 gap-[8px] sm:grid-cols-[1fr_100px]">
                    <ClearableInput value={awardIssuer} onChange={setAwardIssuer} placeholder="Issuer" />
                    <ClearableInput value={awardYear} onChange={setAwardYear} placeholder="Year" />
                  </div>
                  <ClearableInput value={awardNote} onChange={setAwardNote} placeholder="One-line note (optional)" />
                  <button
                    type="button"
                    onClick={handleAddAward}
                    className="min-h-[44px] cursor-pointer rounded-[12px] border-0 bg-[var(--pr)] text-[14px] font-semibold text-[var(--pt)]"
                  >
                    Save award
                  </button>
                </div>
              </details>
            </div>
          )}

          {vaultTab === 'files' && (
            <div className="flex flex-col gap-[12px]">
              {state.docs.length === 0 ? (
                <p className="m-0 text-[13.5px] text-[var(--mu)]">
                  Track which documents you already have ready (only filenames are saved).
                </p>
              ) : (
                state.docs.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-[10px] rounded-[14px] bg-[var(--bg)] px-[13px] py-[11px]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-medium text-[var(--tx)]">{doc.n}</div>
                      <div className="text-[12px] text-[var(--mu)]">{doc.l}</div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${doc.n}`}
                      onClick={() => onDeleteDocument(doc.id)}
                      className="flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent text-[var(--mu)] hover:text-[var(--rd)]"
                    >
                      <Trash2 className="h-[15px] w-[15px]" />
                    </button>
                  </div>
                ))
              )}

              <div className="border-t border-[var(--bd)] pt-[12px] flex flex-col gap-[8px]">
                <ClearableInput
                  value={docName}
                  onChange={setDocName}
                  placeholder="Label, e.g. Transcript or CV"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  onChange={(e) => handleFileChange(e.target.files)}
                  className="w-full rounded-[14px] border-[1.5px] border-transparent bg-[var(--bg)] px-[14px] py-[11px] text-[14px] text-[var(--tx)]"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: AUTOMATION (Scheduled Runs, Sources, Search History) */}
      {activeTab === 'automation' && (
        <div className="anim-fade-up flex flex-col gap-[14px]">
          <div className="vigil-card rounded-[24px] p-[20px]">
            <div className="mb-[6px] flex items-baseline justify-between gap-[8px]">
              <h2 className="font-display text-[17px] font-bold text-[var(--tx)]">
                Scheduled runs
              </h2>
              <span className="tabular-nums text-[12.5px] text-[var(--mu)]">
                {activeJobCount} queued
              </span>
            </div>
            <p className="m-0 mb-[14px] text-[13.5px] text-[var(--mu)]">
              Playwright opens portals, follows Apply links, fills matching fields, and pauses before Submit with a status update in your Inbox.
            </p>

            <label className="mb-[14px] flex min-h-[50px] cursor-pointer items-center justify-between gap-[12px] rounded-[14px] bg-[var(--bg)] px-[14px] py-[10px]">
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold text-[var(--tx)]">
                  Auto-fill when my info is complete
                </span>
                <span className="block text-[12px] text-[var(--mu)]">
                  Automatically start Playwright as soon as a draft finishes
                </span>
              </span>
              <input
                type="checkbox"
                checked={autoRunWhenReady}
                onChange={(e) => onToggleAutoRun(e.target.checked)}
                className="h-[20px] w-[20px] shrink-0 cursor-pointer accent-[var(--pr)]"
              />
            </label>

            {visibleJobs.length === 0 ? (
              <p className="m-0 rounded-[14px] bg-[var(--bg)] px-[14px] py-[14px] text-[13.5px] text-[var(--mu)]">
                Nothing scheduled yet. Prepare any opportunity with complete info, or open its Schedule tab to run Playwright now.
              </p>
            ) : (
              <div className="flex flex-col gap-[8px]">
                {visibleJobs.slice(0, 8).map((job) => (
                  <div key={job.id} className="rounded-[14px] bg-[var(--bg)] p-[13px]">
                    <div className="flex items-start justify-between gap-[10px]">
                      <button
                        type="button"
                        onClick={() => onOpenOpportunity(job.opportunityId)}
                        className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left"
                      >
                        <div className="truncate text-[14.5px] font-semibold text-[var(--tx)]">
                          {job.title}
                        </div>
                        <div className="mt-[2px] text-[12.5px] text-[var(--mu)]">
                          {new Date(job.scheduledFor).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {' · '}
                          <span
                            className={
                              job.status === 'ready_for_review'
                                ? 'font-semibold text-[var(--pr)]'
                                : job.status === 'action_needed' || job.status === 'error'
                                  ? 'font-semibold text-[var(--warn-tx)]'
                                  : ''
                            }
                          >
                            {JOB_STATUS_LABELS[job.status]}
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        disabled={job.status === 'running'}
                        onClick={() => void onDispatchJob(job.id)}
                        className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-[5px] rounded-[10px] border-0 bg-[var(--pl)] px-[11px] text-[12.5px] font-semibold text-[var(--pr)] disabled:opacity-50"
                      >
                        <Play className="h-[12px] w-[12px]" />
                        {job.status === 'error'
                          ? 'Retry'
                          : automation?.githubDispatchConfigured
                            ? 'Run'
                            : 'Queue'}
                      </button>
                    </div>
                    {job.report?.summary && (
                      <p className="m-0 mt-[6px] text-[13px] text-[var(--tx)]/85">
                        {job.report.summary}
                      </p>
                    )}
                    {(job.report?.filledFields || []).length > 0 && (
                      <p className="m-0 mt-[4px] text-[12px] font-medium text-[var(--pr)]">
                        Filled: {job.report!.filledFields.slice(0, 4).join(', ')}
                        {job.report!.filledFields.length > 4
                          ? ` +${job.report!.filledFields.length - 4} more`
                          : ''}
                      </p>
                    )}
                    <div className="mt-[8px] flex flex-wrap items-center gap-[12px]">
                      {job.report?.artifactRunUrl &&
                        isSafeHttpsUrl(job.report.artifactRunUrl) && (
                          <a
                            href={job.report.artifactRunUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[12.5px] font-semibold text-[var(--pr)] no-underline hover:underline"
                          >
                            View screenshot
                          </a>
                        )}
                      {(job.status === 'action_needed' || job.status === 'error') &&
                        isSafeHttpsUrl(job.url) && (
                          <a
                            href={job.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[12.5px] font-semibold text-[var(--tx)] no-underline hover:underline"
                          >
                            Open portal
                          </a>
                        )}
                      <button
                        type="button"
                        onClick={() => void onCancelJob(job.id)}
                        className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] text-[var(--mu)] hover:text-[var(--rd)]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <details className="mt-[14px] border-t border-[var(--bd)] pt-[10px]">
              <summary className="flex min-h-[36px] cursor-pointer items-center justify-between text-[13px] font-semibold text-[var(--mu)]">
                <span>
                  Connection status:{' '}
                  <span className="text-[var(--tx)]">
                    {automation?.githubDispatchConfigured
                      ? 'Connected'
                      : automation?.automationSecretConfigured
                        ? 'Cron ready'
                        : 'Setup needed'}
                  </span>
                </span>
                <ChevronDown className="h-[16px] w-[16px]" />
              </summary>
              <div className="mt-[6px] text-[13px] leading-[1.55] text-[var(--mu)]">
                Set <b className="text-[var(--tx)]">VIGIL_API_URL</b> and{' '}
                <b className="text-[var(--tx)]">VIGIL_AUTOMATION_SECRET</b> in GitHub Actions secrets, and add the matching secret (plus optional{' '}
                <b className="text-[var(--tx)]">GITHUB_TOKEN</b> and{' '}
                <b className="text-[var(--tx)]">GITHUB_REPO</b>) on your server.
              </div>
            </details>
          </div>

          <div className="vigil-card rounded-[24px] p-[20px]">
            <div className="mb-[10px] flex items-center justify-between gap-[8px]">
              <div>
                <h2 className="font-display text-[17px] font-bold text-[var(--tx)]">
                  Opportunity search
                </h2>
                <p className="m-0 text-[12.5px] text-[var(--mu)]">
                  {activeSourcesCount} active official sources
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onRunScan}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-[6px] rounded-[12px] border-0 bg-[var(--pl)] px-[12px] text-[13px] font-semibold text-[var(--pr)] disabled:opacity-50"
              >
                <RefreshCw className={`h-[14px] w-[14px] ${busy ? 'animate-spin' : ''}`} />
                {busy ? 'Searching…' : 'Search now'}
              </button>
            </div>

            {runs.length > 0 && (
              <div className="mb-[12px] flex flex-col divide-y divide-[var(--bd)]">
                {runs.slice(0, 3).map((run) => (
                  <div key={run.id} className="flex items-center justify-between gap-[8px] py-[9px] text-[13px]">
                    <span className="text-[var(--tx)]">
                      {run.status === 'ok'
                        ? `${run.newCount} new · ${run.officialCount} official`
                        : 'Search failed'}
                    </span>
                    <span className="tabular-nums text-[12px] text-[var(--mu)]">
                      {new Date(run.finishedAt).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <details className="border-t border-[var(--bd)] pt-[10px]">
              <summary className="flex min-h-[38px] cursor-pointer items-center justify-between text-[13.5px] font-semibold text-[var(--pr)]">
                <span>Manage sources ({state.sources.length})</span>
                <ChevronDown className="h-[16px] w-[16px]" />
              </summary>
              <div className="mt-[8px] flex flex-col gap-[6px]">
                {state.sources.map((src) => (
                  <div
                    key={src.id}
                    className="flex min-h-[46px] items-center gap-[10px] rounded-[12px] bg-[var(--bg)] px-[12px] py-[8px]"
                  >
                    <input
                      type="checkbox"
                      checked={src.enabled}
                      onChange={() => onToggleSource(src.id)}
                      aria-label={`Toggle ${src.name}`}
                      className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-[var(--pr)]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-medium text-[var(--tx)]">
                        {src.name}
                      </div>
                      <div className="truncate text-[11.5px] text-[var(--mu)]">
                        {formatHostname(src.url)}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${src.name}`}
                      onClick={() => onDeleteSource(src.id)}
                      className="flex h-[32px] w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent text-[var(--mu)] hover:text-[var(--rd)]"
                    >
                      <Trash2 className="h-[14px] w-[14px]" />
                    </button>
                  </div>
                ))}
                <div className="mt-[8px] flex flex-col gap-[8px]">
                  <ClearableInput
                    value={sourceName}
                    onChange={setSourceName}
                    placeholder="Source name (optional)"
                  />
                  <ClearableInput
                    value={sourceUrl}
                    onChange={setSourceUrl}
                    placeholder="https://example.org/scholarships"
                  />
                  <button
                    type="button"
                    onClick={handleAddSource}
                    className="min-h-[42px] cursor-pointer rounded-[12px] border-0 bg-[var(--pr)] text-[13.5px] font-semibold text-[var(--pt)]"
                  >
                    Add source
                  </button>
                </div>
              </div>
            </details>
          </div>
        </div>
      )}

      {/* TAB 4: SETTINGS */}
      {activeTab === 'settings' && (
        <div className="anim-fade-up flex flex-col gap-[14px]">
          <div className="vigil-card rounded-[24px] p-[20px]">
            <h2 className="font-display mb-[14px] text-[17px] font-bold text-[var(--tx)]">
              Matching preferences
            </h2>

            <label className="mb-[7px] block text-[13px] font-medium text-[var(--mu)]">
              Opportunity types
            </label>
            <ChipGroup
              options={KINDS}
              selected={state.kinds}
              multi
              onToggle={(v) => onToggleMulti('kinds', v)}
            />

            <label className="mt-[16px] mb-[7px] block text-[13px] font-medium text-[var(--mu)]">
              Level
            </label>
            <ChipGroup options={LEVELS} selected={state.level} onToggle={onSetLevel} />

            <label className="mt-[16px] mb-[7px] block text-[13px] font-medium text-[var(--mu)]">
              Where
            </label>
            <ChipGroup
              options={DESTINATIONS}
              selected={state.dest}
              multi
              onToggle={(v) => onToggleMulti('dest', v)}
            />

            <label className="mt-[16px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
              Keywords
            </label>
            <ClearableInput
              multiline
              minHeight={78}
              value={state.q}
              onChange={onUpdateQuery}
              placeholder="e.g. fully funded, engineering, remote"
            />

            <label className="mt-[16px] mb-[6px] flex items-center justify-between text-[13px] font-medium text-[var(--mu)]">
              <span>Minimum fit score</span>
              <span className="tabular-nums font-semibold text-[var(--pr)]">{state.minMatch}%</span>
            </label>
            <input
              type="range"
              min={50}
              max={95}
              step={5}
              value={state.minMatch}
              onChange={(e) => onSetMinMatch(Number(e.target.value))}
              className="w-full cursor-pointer accent-[var(--pr)]"
            />

            <label className="mt-[16px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
              Daily goal
            </label>
            <Stepper value={state.cap} onChange={onSetCap} />
          </div>

          <div className="vigil-card rounded-[24px] p-[20px]">
            <h2 className="font-display mb-[14px] text-[17px] font-bold text-[var(--tx)]">
              App preferences
            </h2>

            <label className="mb-[7px] block text-[13px] font-medium text-[var(--mu)]">
              Automatic search schedule
            </label>
            <div className="grid grid-cols-3 gap-[4px] rounded-[12px] bg-[var(--bg)] p-[4px]">
              {CADENCE_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onSetCadence(opt.key)}
                  className={`min-h-[38px] cursor-pointer rounded-[9px] border-0 px-[6px] text-[13px] font-semibold transition-all ${
                    state.cadence === opt.key
                      ? 'bg-[var(--s)] text-[var(--pr)] shadow-sm'
                      : 'bg-transparent text-[var(--mu)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
              Check time
            </label>
            <input
              type="time"
              value={state.time}
              onChange={(e) => onSetTime(e.target.value || '08:00')}
              className="min-h-[46px] w-full rounded-[14px] border-[1.5px] border-transparent bg-[var(--bg)] px-[14px] py-[10px] text-[16px] text-[var(--tx)] focus:border-[var(--pr)] focus:bg-[var(--s)] focus:outline-none"
            />

            <label className="mt-[16px] mb-[7px] block text-[13px] font-medium text-[var(--mu)]">
              Appearance
            </label>
            <ChipGroup
              options={APPEARANCE_OPTIONS}
              selected={themeLabel}
              onToggle={(v) => onSetTheme(v.toLowerCase() as ThemeMode)}
            />

            <button
              type="button"
              onClick={onToggleNotif}
              className={`mt-[16px] min-h-[48px] w-full cursor-pointer rounded-[14px] border-0 p-[13px] text-[15px] font-semibold transition-all active:scale-[0.98] ${
                state.notif
                  ? 'bg-[var(--pr)] text-[var(--pt)]'
                  : 'bg-[var(--s2)] text-[var(--tx)]'
              }`}
            >
              {state.notif ? 'Notifications enabled' : 'Enable notifications'}
            </button>

            <button
              type="button"
              onClick={handleReset}
              className={`mt-[10px] min-h-[46px] w-full cursor-pointer rounded-[14px] border border-[var(--bd)] bg-transparent p-[12px] text-[14px] font-semibold transition-colors ${
                confirmReset
                  ? 'border-[var(--rd)] bg-[var(--rd)]/10 text-[var(--rd)]'
                  : 'text-[var(--mu)] hover:text-[var(--rd)]'
              }`}
            >
              {confirmReset ? 'Tap again to erase local data' : 'Reset all data'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
