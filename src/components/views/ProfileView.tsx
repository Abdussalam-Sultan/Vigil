import { useRef, useState } from 'react';
import { ChevronDown, Pencil, Play, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  CADENCE_OPTIONS,
  DESTINATIONS,
  KINDS,
  LEVELS,
  PROFILE_SECTIONS,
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
  initialsFromName,
  isSafeHttpsUrl,
  missingProfileHighlights,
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
  onCancelScan: () => void;
  onUpdateProfile: (key: string, value: string) => void;
  onUpdateExtra: (id: string, value: string) => void;
  onAddExtra: (label: string, value: string) => void;
  onDeleteExtra: (id: string) => void;
  onAddEssay: (essay: Omit<EssaySnippet, 'id'>) => void;
  onUpdateEssay: (id: string, essay: Omit<EssaySnippet, 'id'>) => void;
  onDeleteEssay: (id: string) => void;
  onAddReferee: (referee: Omit<RefereeRecord, 'id'>) => void;
  onUpdateReferee: (id: string, referee: Omit<RefereeRecord, 'id'>) => void;
  onDeleteReferee: (id: string) => void;
  onAddAward: (award: Omit<AwardRecord, 'id'>) => void;
  onUpdateAward: (id: string, award: Omit<AwardRecord, 'id'>) => void;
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
  completed: 'Submitted',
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
  onCancelScan,
  onUpdateProfile,
  onUpdateExtra,
  onAddExtra,
  onDeleteExtra,
  onAddEssay,
  onUpdateEssay,
  onDeleteEssay,
  onAddReferee,
  onUpdateReferee,
  onDeleteReferee,
  onAddAward,
  onUpdateAward,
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
  const [confirmReset, setConfirmReset] = useState(false);

  // Custom detail form
  const [showExtraForm, setShowExtraForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newValue, setNewValue] = useState('');

  // Vault: Essays
  const [showEssayForm, setShowEssayForm] = useState(false);
  const [editingEssayId, setEditingEssayId] = useState<string | null>(null);
  const [essayTitle, setEssayTitle] = useState('');
  const [essayBody, setEssayBody] = useState('');

  // Vault: Referees
  const [showRefForm, setShowRefForm] = useState(false);
  const [editingRefId, setEditingRefId] = useState<string | null>(null);
  const [refName, setRefName] = useState('');
  const [refRole, setRefRole] = useState('');
  const [refEmail, setRefEmail] = useState('');
  const [refRelation, setRefRelation] = useState('');

  // Vault: Awards
  const [showAwardForm, setShowAwardForm] = useState(false);
  const [editingAwardId, setEditingAwardId] = useState<string | null>(null);
  const [awardTitle, setAwardTitle] = useState('');
  const [awardIssuer, setAwardIssuer] = useState('');
  const [awardYear, setAwardYear] = useState('');
  const [awardNote, setAwardNote] = useState('');

  // Vault: Files
  const [docName, setDocName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sources
  const [showSources, setShowSources] = useState(false);
  const [showSourceForm, setShowSourceForm] = useState(false);
  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');

  const completion = profileCompletion(state);
  const gaps = missingProfileHighlights(state).slice(0, 3);
  const themeLabel = state.theme.charAt(0).toUpperCase() + state.theme.slice(1);
  const activeSourcesCount = state.sources.filter((s) => s.enabled).length;
  const visibleJobs = (automation?.jobs || []).filter((j) => j.status !== 'cancelled');
  const activeJobCount = visibleJobs.filter(
    (j) => j.status === 'scheduled' || j.status === 'running'
  ).length;
  const profileSubtitle = [state.p.course, state.p.school].filter(Boolean).join(' · ') || state.p.email?.trim() || 'Saved locally to tailor matches & fill forms';

  const resetExtraForm = () => {
    setNewLabel('');
    setNewValue('');
    setShowExtraForm(false);
  };

  const handleSaveExtra = () => {
    const l = newLabel.trim();
    const v = newValue.trim();
    if (!l || !v) {
      onNotify('Add both a name and a value.');
      return;
    }
    onAddExtra(l, v);
    resetExtraForm();
  };

  const resetEssayForm = () => {
    setEssayTitle('');
    setEssayBody('');
    setEditingEssayId(null);
    setShowEssayForm(false);
  };

  const handleSaveEssay = () => {
    const t = essayTitle.trim();
    const b = essayBody.trim();
    if (!t || !b) {
      onNotify('Add both a title and text for your story.');
      return;
    }
    if (editingEssayId) {
      onUpdateEssay(editingEssayId, { title: t, body: b });
    } else {
      onAddEssay({ title: t, body: b });
    }
    resetEssayForm();
  };

  const startEditEssay = (essay: EssaySnippet) => {
    setEditingEssayId(essay.id);
    setEssayTitle(essay.title);
    setEssayBody(essay.body);
    setShowEssayForm(true);
  };

  const resetRefForm = () => {
    setRefName('');
    setRefRole('');
    setRefEmail('');
    setRefRelation('');
    setEditingRefId(null);
    setShowRefForm(false);
  };

  const handleSaveReferee = () => {
    const n = refName.trim();
    if (!n) {
      onNotify('Add your referee’s name.');
      return;
    }
    const payload = {
      name: n,
      role: refRole.trim(),
      email: refEmail.trim(),
      relation: refRelation.trim(),
    };
    if (editingRefId) {
      onUpdateReferee(editingRefId, payload);
    } else {
      onAddReferee(payload);
    }
    resetRefForm();
  };

  const startEditReferee = (ref: RefereeRecord) => {
    setEditingRefId(ref.id);
    setRefName(ref.name);
    setRefRole(ref.role);
    setRefEmail(ref.email);
    setRefRelation(ref.relation);
    setShowRefForm(true);
  };

  const resetAwardForm = () => {
    setAwardTitle('');
    setAwardIssuer('');
    setAwardYear('');
    setAwardNote('');
    setEditingAwardId(null);
    setShowAwardForm(false);
  };

  const handleSaveAward = () => {
    const t = awardTitle.trim();
    if (!t) {
      onNotify('Add an award or achievement title.');
      return;
    }
    const payload = {
      title: t,
      issuer: awardIssuer.trim(),
      year: awardYear.trim(),
      note: awardNote.trim(),
    };
    if (editingAwardId) {
      onUpdateAward(editingAwardId, payload);
    } else {
      onAddAward(payload);
    }
    resetAwardForm();
  };

  const startEditAward = (award: AwardRecord) => {
    setEditingAwardId(award.id);
    setAwardTitle(award.title);
    setAwardIssuer(award.issuer);
    setAwardYear(award.year);
    setAwardNote(award.note);
    setShowAwardForm(true);
  };

  const resetSourceForm = () => {
    setSourceName('');
    setSourceUrl('');
    setShowSourceForm(false);
  };

  const handleSaveSource = () => {
    const normalized = normalizeHttpsUrl(sourceUrl);
    if (!normalized) {
      onNotify('Enter a valid source URL.');
      return;
    }
    onAddSource({
      name: sourceName.trim() || formatHostname(normalized),
      url: normalized,
    });
    resetSourceForm();
  };

  const handleFileChange = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onAddDocuments(docName.trim(), files);
    setDocName('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="anim-fade-up mx-auto max-w-[760px]">
      {/* Calm Minimalist Profile Header */}
      <div className="vigil-card mb-[16px] rounded-[24px] border border-[var(--bd)]/70 p-[20px]">
        <div className="flex items-center gap-[14px]">
          <div
            aria-hidden="true"
            className="font-display flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-[15px] bg-[var(--pl)] text-[18px] font-bold text-[var(--pr)]"
          >
            {initialsFromName(state.p.name)}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-display truncate text-[22px] font-bold text-[var(--tx)] sm:text-[24px]">
              {state.p.name?.trim() || 'Your profile'}
            </h1>
            <p className="m-0 mt-[2px] truncate text-[13.5px] text-[var(--mu)]">
              {profileSubtitle}
            </p>
          </div>
          <span className="font-display tabular-nums shrink-0 text-[20px] font-bold text-[var(--pr)]">
            {completion}%
          </span>
        </div>
        <div className="mt-[14px] h-[5px] overflow-hidden rounded-full bg-[var(--bd)]">
          <div
            className="h-full rounded-full bg-[var(--pr)] transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{ width: `${completion}%` }}
          />
        </div>
        {gaps.length > 0 && (
          <p className="m-0 mt-[8px] text-[12.5px] text-[var(--mu)]">
            For stronger matches and form auto-fill, add:{' '}
            <span className="font-medium text-[var(--tx)]">{gaps.join(', ')}</span>
          </p>
        )}
      </div>

      {/* Clean 4-Tab Navigation */}
      <div className="mb-[16px] grid grid-cols-4 gap-[4px] rounded-[14px] bg-[var(--s2)] p-[4px]">
        {PROFILE_TABS.map(([key, label]) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`min-h-[40px] cursor-pointer whitespace-nowrap rounded-[10px] border-0 px-[6px] py-[7px] text-[13px] font-semibold transition-all ${
                active
                  ? 'bg-[var(--s)] text-[var(--tx)] shadow-sm'
                  : 'bg-transparent text-[var(--mu)] hover:text-[var(--tx)]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: DETAILS — Rich Grouped Context */}
      {activeTab === 'details' && (
        <div className="anim-fade-up flex flex-col gap-[16px]">
          {PROFILE_SECTIONS.map((section) => (
            <section
              key={section.id}
              className="vigil-card rounded-[24px] border border-[var(--bd)]/70 p-[20px] sm:p-[22px]"
            >
              <div className="mb-[16px]">
                <h2 className="font-display text-[17px] font-bold text-[var(--tx)]">
                  {section.title}
                </h2>
                <p className="m-0 mt-[2px] text-[13px] text-[var(--mu)]">
                  {section.description}
                </p>
              </div>
              <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
                {section.fields.map((field) => (
                  <div
                    key={field.key}
                    className={field.half ? 'sm:col-span-1' : 'sm:col-span-2'}
                  >
                    <label className="mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
                      {field.label}
                    </label>
                    <ClearableInput
                      type={field.type === 'url' ? 'text' : field.type || 'text'}
                      multiline={field.multiline}
                      minHeight={field.multiline ? 90 : undefined}
                      value={state.p[field.key] || ''}
                      onChange={(v) => onUpdateProfile(field.key, v)}
                      placeholder={field.placeholder || ' '}
                    />
                  </div>
                ))}
              </div>
            </section>
          ))}

          {/* Custom Details with clean Add / Save / Cancel */}
          <section className="vigil-card rounded-[24px] border border-[var(--bd)]/70 p-[20px] sm:p-[22px]">
            <div className="mb-[12px] flex items-center justify-between gap-[10px]">
              <div>
                <h2 className="font-display text-[17px] font-bold text-[var(--tx)]">
                  Custom details
                </h2>
                <p className="m-0 mt-[2px] text-[13px] text-[var(--mu)]">
                  Add any recurring form field (like Matric ID, NYSC status, or cohort).
                </p>
              </div>
              {!showExtraForm && (
                <button
                  type="button"
                  onClick={() => setShowExtraForm(true)}
                  className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-[5px] rounded-[10px] border border-[var(--bd)] bg-transparent px-[12px] text-[13px] font-semibold text-[var(--pr)] hover:bg-[var(--pl)]/40"
                >
                  <Plus className="h-[14px] w-[14px]" />
                  Add
                </button>
              )}
            </div>

            {state.extra.length > 0 && (
              <div className="mb-[12px] flex flex-col gap-[12px]">
                {state.extra.map((item) => (
                  <div key={item.id}>
                    <div className="mb-[5px] flex items-center justify-between text-[13px] font-medium text-[var(--mu)]">
                      <span>{item.l}</span>
                      <button
                        type="button"
                        onClick={() => onDeleteExtra(item.id)}
                        className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--mu)] hover:text-[var(--rd)]"
                      >
                        Remove
                      </button>
                    </div>
                    <ClearableInput
                      value={item.v}
                      onChange={(v) => onUpdateExtra(item.id, v)}
                    />
                  </div>
                ))}
              </div>
            )}

            {showExtraForm && (
              <div className="flex flex-col gap-[10px] rounded-[16px] border border-[var(--bd)] bg-[var(--bg)] p-[14px]">
                <ClearableInput
                  value={newLabel}
                  onChange={setNewLabel}
                  placeholder="Field label, e.g. Student ID or Twitter / X"
                />
                <ClearableInput
                  value={newValue}
                  onChange={setNewValue}
                  placeholder="Value"
                />
                <div className="flex justify-end gap-[8px]">
                  <button
                    type="button"
                    onClick={resetExtraForm}
                    className="min-h-[40px] cursor-pointer rounded-[11px] border border-[var(--bd)] bg-[var(--s)] px-[14px] text-[13.5px] font-semibold text-[var(--tx)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveExtra}
                    className="min-h-[40px] cursor-pointer rounded-[11px] border-0 bg-[var(--pr)] px-[16px] text-[13.5px] font-semibold text-[var(--pt)]"
                  >
                    Save detail
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: VAULT (Essays, Referees, Awards, Files) */}
      {activeTab === 'vault' && (
        <div className="vigil-card anim-fade-up rounded-[24px] border border-[var(--bd)]/70 p-[20px] sm:p-[22px]">
          <div className="mb-[16px] grid grid-cols-4 gap-[4px] rounded-[12px] bg-[var(--bg)] p-[4px]">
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
                      ? 'bg-[var(--s)] text-[var(--tx)] shadow-sm'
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
              <div className="flex items-center justify-between gap-[10px]">
                <p className="m-0 text-[13.5px] text-[var(--mu)]">
                  Reusable stories woven into your tailored statements.
                </p>
                {!showEssayForm && (
                  <button
                    type="button"
                    onClick={() => {
                      resetEssayForm();
                      setShowEssayForm(true);
                    }}
                    className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-[5px] rounded-[10px] border border-[var(--bd)] bg-transparent px-[11px] text-[13px] font-semibold text-[var(--pr)]"
                  >
                    <Plus className="h-[14px] w-[14px]" />
                    New
                  </button>
                )}
              </div>

              {showEssayForm && (
                <div className="flex flex-col gap-[9px] rounded-[16px] border border-[var(--bd)] bg-[var(--bg)] p-[14px]">
                  <ClearableInput
                    value={essayTitle}
                    onChange={setEssayTitle}
                    placeholder="Title, e.g. Leadership story"
                  />
                  <ClearableInput
                    multiline
                    minHeight={104}
                    value={essayBody}
                    onChange={setEssayBody}
                    placeholder="Write once, reuse across applications."
                  />
                  <div className="flex justify-end gap-[8px]">
                    <button
                      type="button"
                      onClick={resetEssayForm}
                      className="min-h-[40px] cursor-pointer rounded-[11px] border border-[var(--bd)] bg-[var(--s)] px-[14px] text-[13.5px] font-semibold text-[var(--tx)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEssay}
                      className="min-h-[40px] cursor-pointer rounded-[11px] border-0 bg-[var(--pr)] px-[16px] text-[13.5px] font-semibold text-[var(--pt)]"
                    >
                      {editingEssayId ? 'Update snippet' : 'Save snippet'}
                    </button>
                  </div>
                </div>
              )}

              {state.essays.map((essay) => (
                <div key={essay.id} className="rounded-[16px] border border-[var(--bd)]/70 bg-[var(--bg)]/60 p-[14px]">
                  <div className="mb-[5px] flex items-center justify-between gap-[8px]">
                    <b className="truncate text-[14.5px] font-semibold text-[var(--tx)]">
                      {essay.title}
                    </b>
                    <div className="flex shrink-0 items-center gap-[4px]">
                      <CopyButton
                        value={essay.body}
                        onError={() => onNotify('Copy blocked. Select the text manually.')}
                      />
                      <button
                        type="button"
                        aria-label={`Edit ${essay.title}`}
                        onClick={() => startEditEssay(essay)}
                        className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent text-[var(--mu)] hover:text-[var(--tx)]"
                      >
                        <Pencil className="h-[14px] w-[14px]" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${essay.title}`}
                        onClick={() => onDeleteEssay(essay.id)}
                        className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent text-[var(--mu)] hover:text-[var(--rd)]"
                      >
                        <Trash2 className="h-[14px] w-[14px]" />
                      </button>
                    </div>
                  </div>
                  <p className="m-0 whitespace-pre-wrap text-[13.5px] leading-[1.5] text-[var(--mu)] [overflow-wrap:anywhere]">
                    {essay.body}
                  </p>
                </div>
              ))}
            </div>
          )}

          {vaultTab === 'referees' && (
            <div className="flex flex-col gap-[12px]">
              <div className="flex items-center justify-between gap-[10px]">
                <p className="m-0 text-[13.5px] text-[var(--mu)]">
                  Keep lecturers and supervisors ready to copy or auto-fill.
                </p>
                {!showRefForm && (
                  <button
                    type="button"
                    onClick={() => {
                      resetRefForm();
                      setShowRefForm(true);
                    }}
                    className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-[5px] rounded-[10px] border border-[var(--bd)] bg-transparent px-[11px] text-[13px] font-semibold text-[var(--pr)]"
                  >
                    <Plus className="h-[14px] w-[14px]" />
                    New
                  </button>
                )}
              </div>

              {showRefForm && (
                <div className="flex flex-col gap-[9px] rounded-[16px] border border-[var(--bd)] bg-[var(--bg)] p-[14px]">
                  <ClearableInput value={refName} onChange={setRefName} placeholder="Full name" />
                  <div className="grid grid-cols-1 gap-[9px] sm:grid-cols-2">
                    <ClearableInput value={refRole} onChange={setRefRole} placeholder="Role & school" />
                    <ClearableInput value={refRelation} onChange={setRefRelation} placeholder="Relationship" />
                  </div>
                  <ClearableInput type="email" value={refEmail} onChange={setRefEmail} placeholder="Email address" />
                  <div className="flex justify-end gap-[8px]">
                    <button
                      type="button"
                      onClick={resetRefForm}
                      className="min-h-[40px] cursor-pointer rounded-[11px] border border-[var(--bd)] bg-[var(--s)] px-[14px] text-[13.5px] font-semibold text-[var(--tx)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveReferee}
                      className="min-h-[40px] cursor-pointer rounded-[11px] border-0 bg-[var(--pr)] px-[16px] text-[13.5px] font-semibold text-[var(--pt)]"
                    >
                      {editingRefId ? 'Update referee' : 'Save referee'}
                    </button>
                  </div>
                </div>
              )}

              {state.referees.map((ref) => (
                <div
                  key={ref.id}
                  className="flex items-start justify-between gap-[10px] rounded-[16px] border border-[var(--bd)]/70 bg-[var(--bg)]/60 p-[14px]"
                >
                  <div className="min-w-0 flex-1">
                    <b className="block truncate text-[14.5px] font-semibold text-[var(--tx)]">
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
                      aria-label={`Edit ${ref.name}`}
                      onClick={() => startEditReferee(ref)}
                      className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent text-[var(--mu)] hover:text-[var(--tx)]"
                    >
                      <Pencil className="h-[14px] w-[14px]" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${ref.name}`}
                      onClick={() => onDeleteReferee(ref.id)}
                      className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent text-[var(--mu)] hover:text-[var(--rd)]"
                    >
                      <Trash2 className="h-[14px] w-[14px]" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {vaultTab === 'awards' && (
            <div className="flex flex-col gap-[12px]">
              <div className="flex items-center justify-between gap-[10px]">
                <p className="m-0 text-[13.5px] text-[var(--mu)]">
                  Honors, Dean’s List mentions, hackathons, or grants won.
                </p>
                {!showAwardForm && (
                  <button
                    type="button"
                    onClick={() => {
                      resetAwardForm();
                      setShowAwardForm(true);
                    }}
                    className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-[5px] rounded-[10px] border border-[var(--bd)] bg-transparent px-[11px] text-[13px] font-semibold text-[var(--pr)]"
                  >
                    <Plus className="h-[14px] w-[14px]" />
                    New
                  </button>
                )}
              </div>

              {showAwardForm && (
                <div className="flex flex-col gap-[9px] rounded-[16px] border border-[var(--bd)] bg-[var(--bg)] p-[14px]">
                  <ClearableInput value={awardTitle} onChange={setAwardTitle} placeholder="Award title" />
                  <div className="grid grid-cols-1 gap-[9px] sm:grid-cols-[1fr_110px]">
                    <ClearableInput value={awardIssuer} onChange={setAwardIssuer} placeholder="Issuer" />
                    <ClearableInput value={awardYear} onChange={setAwardYear} placeholder="Year" />
                  </div>
                  <ClearableInput value={awardNote} onChange={setAwardNote} placeholder="One-line note (optional)" />
                  <div className="flex justify-end gap-[8px]">
                    <button
                      type="button"
                      onClick={resetAwardForm}
                      className="min-h-[40px] cursor-pointer rounded-[11px] border border-[var(--bd)] bg-[var(--s)] px-[14px] text-[13.5px] font-semibold text-[var(--tx)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveAward}
                      className="min-h-[40px] cursor-pointer rounded-[11px] border-0 bg-[var(--pr)] px-[16px] text-[13.5px] font-semibold text-[var(--pt)]"
                    >
                      {editingAwardId ? 'Update award' : 'Save award'}
                    </button>
                  </div>
                </div>
              )}

              {state.awards.map((award) => (
                <div
                  key={award.id}
                  className="flex items-start justify-between gap-[10px] rounded-[16px] border border-[var(--bd)]/70 bg-[var(--bg)]/60 p-[14px]"
                >
                  <div className="min-w-0 flex-1">
                    <b className="block truncate text-[14.5px] font-semibold text-[var(--tx)]">
                      {award.title}
                    </b>
                    <span className="tabular-nums block text-[12.5px] text-[var(--mu)]">
                      {[award.issuer, award.year].filter(Boolean).join(' · ')}
                    </span>
                    {award.note && (
                      <p className="m-0 mt-[3px] text-[13px] text-[var(--tx)]/85">{award.note}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-[2px]">
                    <button
                      type="button"
                      aria-label={`Edit ${award.title}`}
                      onClick={() => startEditAward(award)}
                      className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent text-[var(--mu)] hover:text-[var(--tx)]"
                    >
                      <Pencil className="h-[14px] w-[14px]" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${award.title}`}
                      onClick={() => onDeleteAward(award.id)}
                      className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent text-[var(--mu)] hover:text-[var(--rd)]"
                    >
                      <Trash2 className="h-[14px] w-[14px]" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {vaultTab === 'files' && (
            <div className="flex flex-col gap-[12px]">
              <p className="m-0 text-[13.5px] text-[var(--mu)]">
                Track which documents are ready to upload (only filenames are saved).
              </p>
              {state.docs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-[10px] rounded-[14px] border border-[var(--bd)]/70 bg-[var(--bg)]/60 px-[13px] py-[11px]"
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
              ))}

              <div className="flex flex-col gap-[8px] border-t border-[var(--bd)] pt-[12px]">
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
                  className="w-full rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] px-[14px] py-[11px] text-[14px] text-[var(--tx)]"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: AUTOMATION (Scheduled Runs, Sources, Search History) */}
      {activeTab === 'automation' && (
        <div className="anim-fade-up flex flex-col gap-[16px]">
          <div className="vigil-card rounded-[24px] border border-[var(--bd)]/70 p-[20px] sm:p-[22px]">
            <div className="mb-[6px] flex items-baseline justify-between gap-[8px]">
              <h2 className="font-display text-[17px] font-bold text-[var(--tx)]">
                Playwright form auto-fill
              </h2>
              <span className="tabular-nums text-[12.5px] text-[var(--mu)]">
                {activeJobCount} active
              </span>
            </div>
            <p className="m-0 mb-[14px] text-[13.5px] text-[var(--mu)]">
              Opens portals, follows Apply links, fills matching fields, and pauses before Submit with a live update in your Inbox.
            </p>

            <label className="mb-[14px] flex min-h-[52px] cursor-pointer items-center justify-between gap-[12px] rounded-[14px] border border-[var(--bd)]/80 bg-[var(--bg)]/60 px-[14px] py-[10px]">
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold text-[var(--tx)]">
                  Auto-fill when my info is complete
                </span>
                <span className="block text-[12px] text-[var(--mu)]">
                  Start Playwright automatically once a draft finishes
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
              <p className="m-0 rounded-[14px] bg-[var(--bg)]/70 px-[14px] py-[14px] text-[13.5px] text-[var(--mu)]">
                Nothing queued yet. Prepare any opportunity with complete info, or open its Schedule tab to run Playwright now.
              </p>
            ) : (
              <div className="flex flex-col gap-[10px]">
                {visibleJobs.slice(0, 8).map((job) => (
                  <div
                    key={job.id}
                    className="rounded-[16px] border border-[var(--bd)]/70 bg-[var(--bg)]/60 p-[14px]"
                  >
                    <div className="flex items-start justify-between gap-[10px]">
                      <button
                        type="button"
                        onClick={() => onOpenOpportunity(job.opportunityId)}
                        className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left"
                      >
                        <div className="truncate text-[14.5px] font-semibold text-[var(--tx)]">
                          {job.title}
                        </div>
                        <div className="tabular-nums mt-[2px] text-[12.5px] text-[var(--mu)]">
                          {new Date(job.scheduledFor).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {' · '}
                          <span
                            className={
                              job.status === 'ready_for_review' || job.status === 'completed'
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
                        className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--mu)] hover:text-[var(--rd)]"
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
                  Runner status:{' '}
                  <span className="text-[var(--tx)]">
                    {automation?.githubDispatchConfigured
                      ? 'Connected for instant runs'
                      : automation?.automationSecretConfigured
                        ? 'Scheduled cron ready'
                        : 'Setup needed'}
                  </span>
                </span>
                <ChevronDown className="h-[16px] w-[16px]" />
              </summary>
              <p className="m-0 mt-[6px] text-[13px] leading-[1.55] text-[var(--mu)]">
                Keep <b className="text-[var(--tx)]">VIGIL_API_URL</b> and{' '}
                <b className="text-[var(--tx)]">VIGIL_AUTOMATION_SECRET</b> set in GitHub Actions secrets, and add matching secrets (plus optional{' '}
                <b className="text-[var(--tx)]">GITHUB_TOKEN</b> and{' '}
                <b className="text-[var(--tx)]">GITHUB_REPO</b>) on your server.
              </p>
            </details>
          </div>

          <div className="vigil-card rounded-[24px] border border-[var(--bd)]/70 p-[20px] sm:p-[22px]">
            <div className="mb-[10px] flex items-center justify-between gap-[8px]">
              <div>
                <h2 className="font-display text-[17px] font-bold text-[var(--tx)]">
                  Opportunity search
                </h2>
                <p className="m-0 text-[12.5px] text-[var(--mu)]">
                  Open web + {activeSourcesCount} extra source{activeSourcesCount === 1 ? '' : 's'}
                </p>
              </div>
              {busy ? (
                <button
                  type="button"
                  onClick={onCancelScan}
                  className="min-h-[40px] cursor-pointer rounded-[11px] border border-[var(--bd)] bg-[var(--s2)] px-[13px] text-[13px] font-semibold text-[var(--tx)] hover:text-[var(--rd)]"
                >
                  Cancel
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRunScan}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-[6px] rounded-[11px] border-0 bg-[var(--pl)] px-[13px] text-[13px] font-semibold text-[var(--pr)]"
                >
                  <RefreshCw className="h-[14px] w-[14px]" />
                  Search now
                </button>
              )}
            </div>

            {runs.length > 0 && (
              <div className="mb-[12px] flex flex-col divide-y divide-[var(--bd)]">
                {runs.slice(0, 3).map((run) => (
                  <div
                    key={run.id}
                    className="flex items-center justify-between gap-[8px] py-[9px] text-[13px]"
                  >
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

            <div className="border-t border-[var(--bd)] pt-[10px]">
              <button
                type="button"
                onClick={() => setShowSources((v) => !v)}
                className="flex min-h-[38px] w-full cursor-pointer items-center justify-between border-0 bg-transparent p-0 text-[13.5px] font-semibold text-[var(--pr)]"
              >
                <span>Manage sources ({state.sources.length})</span>
                <ChevronDown
                  className={`h-[16px] w-[16px] transition-transform ${showSources ? 'rotate-180' : ''}`}
                />
              </button>

              {showSources && (
                <div className="mt-[10px] flex flex-col gap-[8px]">
                  {state.sources.map((src) => (
                    <div
                      key={src.id}
                      className="flex min-h-[46px] items-center gap-[10px] rounded-[12px] border border-[var(--bd)]/70 bg-[var(--bg)]/60 px-[12px] py-[8px]"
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

                  {showSourceForm ? (
                    <div className="mt-[6px] flex flex-col gap-[8px] rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-[12px]">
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
                      <div className="flex justify-end gap-[8px]">
                        <button
                          type="button"
                          onClick={resetSourceForm}
                          className="min-h-[38px] cursor-pointer rounded-[10px] border border-[var(--bd)] bg-[var(--s)] px-[13px] text-[13px] font-semibold text-[var(--tx)]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveSource}
                          className="min-h-[38px] cursor-pointer rounded-[10px] border-0 bg-[var(--pr)] px-[14px] text-[13px] font-semibold text-[var(--pt)]"
                        >
                          Add source
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowSourceForm(true)}
                      className="mt-[4px] inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-[5px] rounded-[11px] border border-[var(--bd)] bg-transparent text-[13px] font-semibold text-[var(--pr)]"
                    >
                      <Plus className="h-[14px] w-[14px]" />
                      Add custom source
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SETTINGS */}
      {activeTab === 'settings' && (
        <div className="anim-fade-up flex flex-col gap-[16px]">
          <div className="vigil-card rounded-[24px] border border-[var(--bd)]/70 p-[20px] sm:p-[22px]">
            <h2 className="font-display mb-[14px] text-[17px] font-bold text-[var(--tx)]">
              Matching filters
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
              Preferred locations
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
              placeholder="e.g. fully funded, engineering, remote, no application fee"
            />

            <label className="mt-[16px] mb-[6px] flex items-center justify-between text-[13px] font-medium text-[var(--mu)]">
              <span>Minimum fit score</span>
              <span className="tabular-nums font-semibold text-[var(--pr)]">
                {state.minMatch}%
              </span>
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

          <div className="vigil-card rounded-[24px] border border-[var(--bd)]/70 p-[20px] sm:p-[22px]">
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
                      ? 'bg-[var(--s)] text-[var(--tx)] shadow-sm'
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
              className="min-h-[46px] w-full rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] px-[14px] py-[10px] text-[16px] text-[var(--tx)] focus:border-[var(--pr)] focus:bg-[var(--s)] focus:outline-none"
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
              className={`mt-[16px] min-h-[48px] w-full cursor-pointer rounded-[13px] border-0 p-[13px] text-[15px] font-semibold transition-all active:scale-[0.98] ${
                state.notif
                  ? 'bg-[var(--pr)] text-[var(--pt)]'
                  : 'bg-[var(--s2)] text-[var(--tx)]'
              }`}
            >
              {state.notif ? 'Notifications enabled' : 'Enable notifications'}
            </button>

            <div className="mt-[12px] border-t border-[var(--bd)] pt-[12px]">
              {confirmReset ? (
                <div className="flex gap-[10px]">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[46px] flex-1 cursor-pointer rounded-[13px] border border-[var(--bd)] bg-transparent p-[12px] text-[14px] font-semibold text-[var(--tx)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={onResetAll}
                    className="min-h-[46px] flex-1 cursor-pointer rounded-[13px] border-0 bg-[var(--rd)] p-[12px] text-[14px] font-semibold text-white"
                  >
                    Confirm reset
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[46px] w-full cursor-pointer rounded-[13px] border border-[var(--bd)] bg-transparent p-[12px] text-[14px] font-semibold text-[var(--mu)] transition-colors hover:text-[var(--rd)]"
                >
                  Reset all data
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
