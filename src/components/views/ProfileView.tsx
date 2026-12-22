import { useRef, useState } from 'react';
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

interface ProfileViewProps {
  state: VigilState;
  runs: DiscoveryRunLog[];
  automation: AutomationStatusResponse | null;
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

export function ProfileView({
  state,
  runs,
  automation,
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
  const [newLabel, setNewLabel] = useState('');
  const [newValue, setNewValue] = useState('');
  const [docName, setDocName] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  // Vault states
  const [vaultTab, setVaultTab] = useState<'essays' | 'referees' | 'awards'>('essays');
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

  // Sources state
  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const completion = profileCompletion(state);
  const themeLabel =
    state.theme.charAt(0).toUpperCase() + state.theme.slice(1);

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
    }
  };

  const activeSourcesCount = state.sources.filter((s) => s.enabled).length;

  return (
    <div className="anim-fade-up">
      <h1 className="font-display mb-[4px] text-[30px] font-bold">Profile</h1>
      <p className="mb-[18px] text-[var(--mu)]">
        Saved on this device. Vigil fills every application from this.
      </p>

      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-[20px]">
        {/* Left Column: Core Profile + Structured Vault */}
        <div>
          <div className="vigil-card mb-[14px] rounded-[26px] p-[20px]">
            <div className="flex items-center gap-[10px]">
              <b className="tabular-nums flex-1 text-[15px] font-semibold text-[var(--tx)]">
                {completion}% complete
              </b>
            </div>
            <div className="mt-[8px] mb-[6px] h-[8px] overflow-hidden rounded-[9px] bg-[var(--s2)]">
              <i
                className="block h-full rounded-[9px] bg-[var(--pr)] transition-[width] duration-400 ease-[cubic-bezier(0.16,1,0.3,1)]"
                style={{ width: `${completion}%` }}
              />
            </div>

            {PROFILE_FIELDS.map((field) => (
              <div key={field.key}>
                <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
                  {field.label}
                </label>
                <ClearableInput
                  type={field.type || 'text'}
                  value={state.p[field.key] || ''}
                  onChange={(v) => onUpdateProfile(field.key, v)}
                />
              </div>
            ))}

            <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
              About you
            </label>
            <ClearableInput
              multiline
              value={state.p.bio || ''}
              onChange={(v) => onUpdateProfile('bio', v)}
              placeholder="Achievements, goals, story. Two or three real sentences is enough."
            />

            {state.extra.map((item) => (
              <div key={item.id}>
                <label className="mt-[14px] mb-[5px] flex items-center justify-between text-[13px] font-medium text-[var(--mu)]">
                  <span>{item.l}</span>
                  <button
                    type="button"
                    onClick={() => onDeleteExtra(item.id)}
                    className="cursor-pointer border-0 bg-transparent p-[4px] text-[13px] font-normal text-[var(--mu)] underline hover:text-[var(--tx)]"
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

            <details className="mt-[12px]">
              <summary className="cursor-pointer py-[8px] text-[14.5px] font-semibold text-[var(--pr)]">
                + Add another detail
              </summary>
              <p className="mt-[2px] mb-[10px] text-[14px] text-[var(--mu)]">
                Anything applications may ask: passport number, LinkedIn, GitHub…
              </p>
              <ClearableInput
                value={newLabel}
                onChange={setNewLabel}
                placeholder="Name, e.g. LinkedIn"
              />
              <div className="mt-[8px]">
                <ClearableInput
                  value={newValue}
                  onChange={setNewValue}
                  placeholder="Value"
                />
              </div>
              <div className="mt-[14px] flex gap-[10px]">
                <button
                  type="button"
                  onClick={handleAddExtra}
                  className="flex-1 cursor-pointer rounded-[16px] border-0 bg-[var(--pr)] p-[10px] text-center text-[14px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.97]"
                >
                  Add detail
                </button>
              </div>
            </details>
          </div>

          {/* Structured Application Vault */}
          <div className="mx-[4px] mt-[20px] mb-[8px] text-[13px] font-semibold text-[var(--mu)]">
            Application vault
          </div>
          <div className="vigil-card mb-[14px] rounded-[26px] p-[20px]">
            <p className="m-0 mb-[12px] text-[13.5px] text-[var(--mu)]">
              Save reusable stories, referees, and awards so Vigil weaves them straight into drafts.
            </p>

            {/* Segmented Control */}
            <div className="mb-[14px] grid grid-cols-3 gap-[4px] rounded-[14px] bg-[var(--bg)] p-[4px]">
              {(
                [
                  ['essays', `Essays (${state.essays.length})`],
                  ['referees', `Referees (${state.referees.length})`],
                  ['awards', `Awards (${state.awards.length})`],
                ] as const
              ).map(([key, label]) => {
                const active = vaultTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setVaultTab(key)}
                    className={`tabular-nums cursor-pointer whitespace-nowrap rounded-[10px] border-0 px-[6px] py-[8px] text-[12.5px] font-semibold transition-all duration-150 ${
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

            {vaultTab === 'essays' && (
              <div>
                {state.essays.length === 0 ? (
                  <p className="m-0 mb-[12px] text-[13.5px] text-[var(--mu)]">
                    No essay snippets saved yet.
                  </p>
                ) : (
                  <div className="mb-[14px] flex flex-col gap-[8px]">
                    {state.essays.map((essay) => (
                      <div
                        key={essay.id}
                        className="rounded-[16px] bg-[var(--bg)] p-[12px]"
                      >
                        <div className="mb-[4px] flex items-center justify-between gap-[8px]">
                          <b className="text-[14px] font-semibold text-[var(--tx)]">
                            {essay.title}
                          </b>
                          <div className="flex items-center gap-[6px]">
                            <CopyButton
                              value={essay.body}
                              onError={() =>
                                onNotify('Copy blocked. Select the text manually.')
                              }
                            />
                            <button
                              type="button"
                              onClick={() => onDeleteEssay(essay.id)}
                              className="cursor-pointer border-0 bg-transparent px-[4px] text-[12.5px] text-[var(--mu)] underline hover:text-[var(--rd)]"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                        <p className="m-0 whitespace-pre-wrap text-[13.5px] text-[var(--mu)] [overflow-wrap:anywhere]">
                          {essay.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <label className="mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
                  Story title
                </label>
                <ClearableInput
                  value={essayTitle}
                  onChange={setEssayTitle}
                  placeholder="e.g. Leadership story or Career goals"
                />
                <label className="mt-[10px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
                  Reusable paragraph
                </label>
                <ClearableInput
                  multiline
                  minHeight={92}
                  value={essayBody}
                  onChange={setEssayBody}
                  placeholder="Write once, reuse across statements and short answers."
                />
                <button
                  type="button"
                  onClick={handleAddEssay}
                  className="mt-[12px] w-full cursor-pointer rounded-[14px] border-0 bg-[var(--pr)] p-[11px] text-[14px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.97]"
                >
                  Save essay snippet
                </button>
              </div>
            )}

            {vaultTab === 'referees' && (
              <div>
                {state.referees.length === 0 ? (
                  <p className="m-0 mb-[12px] text-[13.5px] text-[var(--mu)]">
                    No referees saved yet.
                  </p>
                ) : (
                  <div className="mb-[14px] flex flex-col gap-[8px]">
                    {state.referees.map((ref) => {
                      const summary = `${ref.name}${ref.role ? `, ${ref.role}` : ''}${ref.email ? ` (${ref.email})` : ''}`;
                      return (
                        <div
                          key={ref.id}
                          className="rounded-[16px] bg-[var(--bg)] p-[12px]"
                        >
                          <div className="flex items-start justify-between gap-[8px]">
                            <div className="min-w-0 flex-1">
                              <b className="block text-[14px] font-semibold text-[var(--tx)]">
                                {ref.name}
                              </b>
                              <span className="block text-[13px] text-[var(--mu)]">
                                {[ref.role, ref.relation].filter(Boolean).join(' · ') || 'Referee'}
                              </span>
                              {ref.email && (
                                <span className="block text-[13px] text-[var(--tx)]/85 [overflow-wrap:anywhere]">
                                  {ref.email}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-[6px]">
                              <CopyButton
                                value={ref.email || summary}
                                label={ref.email ? 'Email' : 'Copy'}
                                onError={() =>
                                  onNotify('Copy blocked. Select the text manually.')
                                }
                              />
                              <button
                                type="button"
                                onClick={() => onDeleteReferee(ref.id)}
                                className="cursor-pointer border-0 bg-transparent px-[4px] text-[12.5px] text-[var(--mu)] underline hover:text-[var(--rd)]"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <label className="mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
                  Referee name
                </label>
                <ClearableInput
                  value={refName}
                  onChange={setRefName}
                  placeholder="e.g. Dr. Ada Okafor"
                />
                <div className="mt-[10px] grid grid-cols-1 gap-[10px] sm:grid-cols-2">
                  <div>
                    <label className="mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
                      Role &amp; institution
                    </label>
                    <ClearableInput
                      value={refRole}
                      onChange={setRefRole}
                      placeholder="Senior Lecturer"
                    />
                  </div>
                  <div>
                    <label className="mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
                      Relationship
                    </label>
                    <ClearableInput
                      value={refRelation}
                      onChange={setRefRelation}
                      placeholder="Project supervisor"
                    />
                  </div>
                </div>
                <label className="mt-[10px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
                  Email
                </label>
                <ClearableInput
                  type="email"
                  value={refEmail}
                  onChange={setRefEmail}
                  placeholder="referee@university.edu"
                />
                <button
                  type="button"
                  onClick={handleAddReferee}
                  className="mt-[12px] w-full cursor-pointer rounded-[14px] border-0 bg-[var(--pr)] p-[11px] text-[14px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.97]"
                >
                  Save referee
                </button>
              </div>
            )}

            {vaultTab === 'awards' && (
              <div>
                {state.awards.length === 0 ? (
                  <p className="m-0 mb-[12px] text-[13.5px] text-[var(--mu)]">
                    No awards or achievements saved yet.
                  </p>
                ) : (
                  <div className="mb-[14px] flex flex-col gap-[8px]">
                    {state.awards.map((award) => (
                      <div
                        key={award.id}
                        className="rounded-[16px] bg-[var(--bg)] p-[12px]"
                      >
                        <div className="flex items-start justify-between gap-[8px]">
                          <div className="min-w-0 flex-1">
                            <b className="block text-[14px] font-semibold text-[var(--tx)]">
                              {award.title}
                            </b>
                            <span className="block text-[12.5px] text-[var(--mu)]">
                              {[award.issuer, award.year].filter(Boolean).join(' · ')}
                            </span>
                            {award.note && (
                              <p className="m-0 mt-[4px] text-[13px] text-[var(--tx)]/90">
                                {award.note}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteAward(award.id)}
                            className="cursor-pointer border-0 bg-transparent px-[4px] text-[12.5px] text-[var(--mu)] underline hover:text-[var(--rd)]"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <label className="mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
                  Award or honor
                </label>
                <ClearableInput
                  value={awardTitle}
                  onChange={setAwardTitle}
                  placeholder="e.g. Dean’s List or Hackathon Winner"
                />
                <div className="mt-[10px] grid grid-cols-1 gap-[10px] sm:grid-cols-[1fr_110px]">
                  <div>
                    <label className="mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
                      Issuer
                    </label>
                    <ClearableInput
                      value={awardIssuer}
                      onChange={setAwardIssuer}
                      placeholder="Organization"
                    />
                  </div>
                  <div>
                    <label className="mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
                      Year
                    </label>
                    <ClearableInput
                      value={awardYear}
                      onChange={setAwardYear}
                      placeholder="2026"
                    />
                  </div>
                </div>
                <label className="mt-[10px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
                  One-line impact note (optional)
                </label>
                <ClearableInput
                  value={awardNote}
                  onChange={setAwardNote}
                  placeholder="e.g. Top 3 of 120 student teams"
                />
                <button
                  type="button"
                  onClick={handleAddAward}
                  className="mt-[12px] w-full cursor-pointer rounded-[14px] border-0 bg-[var(--pr)] p-[11px] text-[14px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.97]"
                >
                  Save award
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Documents, Search Settings, Sources & Schedule */}
        <div>
          <div className="mx-[4px] mt-[20px] mb-[8px] text-[13px] font-semibold text-[var(--mu)] lg:mt-0">
            Documents
          </div>
          <div className="vigil-card mb-[14px] rounded-[26px] p-[20px]">
            {state.docs.length === 0 ? (
              <p className="m-0 text-[14px] text-[var(--mu)]">No documents yet.</p>
            ) : (
              <div className="mb-[6px]">
                {state.docs.map((doc) => (
                  <div
                    key={doc.id}
                    className="mt-[8px] flex items-center gap-[8px] rounded-[14px] bg-[var(--bg)] py-[8px] pr-[8px] pl-[14px] first:mt-0"
                  >
                    <span className="min-w-0 flex-1 text-[14px] text-[var(--tx)] [overflow-wrap:anywhere]">
                      {doc.n}
                      <small className="block text-[12px] text-[var(--mu)]">
                        {doc.l}
                      </small>
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteDocument(doc.id)}
                      className="shrink-0 cursor-pointer rounded-[10px] border-0 bg-[var(--pl)] px-[12px] py-[5px] text-[12.5px] font-semibold text-[var(--pr)] transition-all duration-150 hover:opacity-85 active:scale-95"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
              Document name (optional)
            </label>
            <ClearableInput
              value={docName}
              onChange={setDocName}
              placeholder="e.g. Recommendation letter"
            />

            <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
              Choose files
            </label>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={(e) => handleFileChange(e.target.files)}
              className="w-full rounded-[14px] border-[1.5px] border-transparent bg-[var(--bg)] px-[14px] py-[11px] text-[15px] text-[var(--tx)] transition-colors focus:border-[var(--pr)] focus:bg-[var(--s)] focus:outline-none"
            />
            <p className="mt-[8px] mb-0 text-[13.5px] text-[var(--mu)]">
              Only file names are saved. Attach the files themselves on the
              application page.
            </p>
          </div>

          <div className="mx-[4px] mt-[20px] mb-[8px] text-[13px] font-semibold text-[var(--mu)]">
            Search settings
          </div>
          <div className="vigil-card mb-[14px] rounded-[26px] p-[20px]">
            <label className="mb-[7px] block text-[13px] font-medium text-[var(--mu)]">
              Types
            </label>
            <ChipGroup
              options={KINDS}
              selected={state.kinds}
              multi
              onToggle={(v) => onToggleMulti('kinds', v)}
            />

            <label className="mt-[14px] mb-[7px] block text-[13px] font-medium text-[var(--mu)]">
              Level
            </label>
            <ChipGroup
              options={LEVELS}
              selected={state.level}
              onToggle={onSetLevel}
            />

            <label className="mt-[14px] mb-[7px] block text-[13px] font-medium text-[var(--mu)]">
              Where
            </label>
            <ChipGroup
              options={DESTINATIONS}
              selected={state.dest}
              multi
              onToggle={(v) => onToggleMulti('dest', v)}
            />

            <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
              Specifics
            </label>
            <ClearableInput
              multiline
              value={state.q}
              onChange={onUpdateQuery}
              placeholder="e.g. fully funded, engineering"
            />

            <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
              Applications per day
            </label>
            <Stepper value={state.cap} onChange={onSetCap} />

            <div className="mt-[16px] flex gap-[10px]">
              <button
                type="button"
                onClick={onToggleNotif}
                className={`flex-1 cursor-pointer rounded-[16px] border-0 p-[15px] text-center text-[16px] font-semibold transition-all duration-150 active:scale-[0.97] ${
                  state.notif
                    ? 'bg-[var(--pr)] text-[var(--pt)]'
                    : 'bg-[var(--s2)] text-[var(--tx)] hover:opacity-90'
                }`}
              >
                {state.notif ? 'Alerts on' : 'Turn on alerts'}
              </button>
            </div>

            <label className="mt-[16px] mb-[7px] block text-[13px] font-medium text-[var(--mu)]">
              Appearance
            </label>
            <ChipGroup
              options={APPEARANCE_OPTIONS}
              selected={themeLabel}
              onToggle={(v) => onSetTheme(v.toLowerCase() as ThemeMode)}
            />
          </div>

          {/* Scheduled Playwright Automation Queue */}
          {(() => {
            const visibleJobs: AutomationJobSummary[] = (automation?.jobs || []).filter(
              (j) => j.status !== 'cancelled'
            );
            const activeCount = visibleJobs.filter(
              (j) => j.status === 'scheduled' || j.status === 'running'
            ).length;
            const statusLabels: Record<AutomationJobSummary['status'], string> = {
              scheduled: 'Scheduled',
              running: 'Running',
              ready_for_review: 'Review ready',
              action_needed: 'Action needed',
              completed: 'Done',
              cancelled: 'Cancelled',
              error: 'Failed',
            };
            return (
              <>
                <div className="mx-[4px] mt-[20px] mb-[8px] flex items-center justify-between text-[13px] font-semibold text-[var(--mu)]">
                  <span>Scheduled automation</span>
                  <span className="tabular-nums font-medium">
                    {activeCount} queued
                  </span>
                </div>
                <div className="vigil-card mb-[14px] rounded-[26px] p-[20px]">
                  <p className="m-0 mb-[12px] text-[13.5px] text-[var(--mu)]">
                    Schedule Playwright runs from any ready application sheet. GitHub Actions opens the portal at your set time, fills matching fields, captures a screenshot, and pauses before Submit.
                  </p>

                  {visibleJobs.length === 0 ? (
                    <div className="rounded-[16px] bg-[var(--bg)] px-[14px] py-[14px] text-[13px] text-[var(--mu)]">
                      No scheduled runs yet. Open any ready application and pick a date &amp; time.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-[8px]">
                      {visibleJobs.slice(0, 6).map((job) => (
                        <div
                          key={job.id}
                          className="rounded-[16px] bg-[var(--bg)] p-[12px]"
                        >
                          <div className="flex items-start justify-between gap-[8px]">
                            <button
                              type="button"
                              onClick={() => onOpenOpportunity(job.opportunityId)}
                              className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left"
                            >
                              <div className="truncate text-[14px] font-semibold text-[var(--tx)]">
                                {job.title}
                              </div>
                              <div className="mt-[2px] text-[12px] text-[var(--mu)]">
                                {new Date(job.scheduledFor).toLocaleString([], {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                                {' · '}
                                {job.mode === 'fill_and_review'
                                  ? 'Fill & pause'
                                  : 'Pre-flight'}
                              </div>
                            </button>
                            <span
                              className="shrink-0 rounded-full px-[9px] py-[2px] text-[11.5px] font-semibold whitespace-nowrap"
                              style={{
                                backgroundColor:
                                  job.status === 'ready_for_review'
                                    ? 'var(--pl)'
                                    : job.status === 'action_needed' || job.status === 'error'
                                      ? 'var(--warn-bg)'
                                      : 'var(--s2)',
                                color:
                                  job.status === 'ready_for_review'
                                    ? 'var(--pr)'
                                    : job.status === 'action_needed' || job.status === 'error'
                                      ? 'var(--warn-tx)'
                                      : 'var(--tx)',
                              }}
                            >
                              {statusLabels[job.status]}
                            </span>
                          </div>
                          {job.report?.summary && (
                            <p className="m-0 mt-[6px] text-[12.5px] text-[var(--tx)]/85">
                              {job.report.summary}
                            </p>
                          )}
                          <div className="mt-[8px] flex flex-wrap items-center gap-[8px]">
                            <button
                              type="button"
                              disabled={job.status === 'running'}
                              onClick={() => void onDispatchJob(job.id)}
                              className="min-h-[34px] cursor-pointer rounded-[10px] border-0 bg-[var(--pl)] px-[11px] py-[5px] text-[12px] font-semibold text-[var(--pr)] active:scale-[0.97] disabled:opacity-50"
                            >
                              {automation?.githubDispatchConfigured ? 'Run now' : 'Queue next'}
                            </button>
                            {job.report?.artifactRunUrl &&
                              isSafeHttpsUrl(job.report.artifactRunUrl) && (
                                <a
                                  href={job.report.artifactRunUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-h-[34px] items-center rounded-[10px] bg-[var(--s2)] px-[11px] py-[5px] text-[12px] font-semibold text-[var(--tx)] no-underline"
                                >
                                  Report
                                </a>
                              )}
                            <button
                              type="button"
                              onClick={() => void onCancelJob(job.id)}
                              className="min-h-[34px] cursor-pointer border-0 bg-transparent px-[6px] py-[5px] text-[12px] text-[var(--mu)] underline hover:text-[var(--rd)]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <details className="mt-[12px]">
                    <summary className="cursor-pointer py-[4px] text-[13px] font-semibold text-[var(--pr)]">
                      GitHub Actions setup checklist
                    </summary>
                    <div className="mt-[6px] rounded-[14px] bg-[var(--bg)] p-[12px] text-[12.5px] leading-[1.5] text-[var(--mu)]">
                      <p className="m-0 mb-[6px]">
                        Workflow files are ready in <b>.github/workflows/</b>.
                      </p>
                      <div className="mb-[6px]">
                        1. In GitHub repo <b>Settings → Secrets → Actions</b>, add:
                        <div className="mt-[3px] font-medium text-[var(--tx)]">
                          VIGIL_API_URL · VIGIL_AUTOMATION_SECRET
                        </div>
                      </div>
                      <div className="mb-[6px]">
                        2. On your Vigil server environment, set matching <b>VIGIL_AUTOMATION_SECRET</b> (and optional <b>GITHUB_TOKEN</b> + <b>GITHUB_REPO</b> for instant mobile “Run now”).
                      </div>
                      <div>
                        Status:{' '}
                        <span className="font-medium text-[var(--tx)]">
                          {automation?.githubDispatchConfigured
                            ? 'Instant dispatch connected'
                            : automation?.automationSecretConfigured
                              ? 'Cron queue ready (every 30 min)'
                              : 'Waiting for server secrets'}
                        </span>
                      </div>
                    </div>
                  </details>
                </div>
              </>
            );
          })()}

          {/* Sources & Schedule */}
          <div className="mx-[4px] mt-[20px] mb-[8px] flex items-center justify-between text-[13px] font-semibold text-[var(--mu)]">
            <span>Sources &amp; schedule</span>
            <span className="tabular-nums font-medium">
              {activeSourcesCount} active
            </span>
          </div>
          <div className="vigil-card mb-[14px] rounded-[26px] p-[20px]">
            <label className="mb-[7px] block text-[13px] font-medium text-[var(--mu)]">
              Search cadence
            </label>
            <div className="grid grid-cols-3 gap-[4px] rounded-[14px] bg-[var(--bg)] p-[4px]">
              {CADENCE_OPTIONS.map((opt) => {
                const active = state.cadence === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => onSetCadence(opt.key)}
                    className={`cursor-pointer rounded-[10px] border-0 px-[8px] py-[8px] text-[13px] font-semibold transition-all duration-150 ${
                      active
                        ? 'bg-[var(--s)] text-[var(--pr)] shadow-sm'
                        : 'bg-transparent text-[var(--mu)] hover:text-[var(--tx)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
              Morning search time
            </label>
            <input
              type="time"
              value={state.time}
              onChange={(e) => onSetTime(e.target.value || '08:00')}
              className="w-full rounded-[14px] border-[1.5px] border-transparent bg-[var(--bg)] px-[14px] py-[13px] text-[16px] text-[var(--tx)] transition-colors focus:border-[var(--pr)] focus:bg-[var(--s)] focus:outline-none"
            />

            <label className="mt-[14px] mb-[6px] flex items-center justify-between text-[13px] font-medium text-[var(--mu)]">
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

            <div className="mt-[16px] mb-[6px] text-[13px] font-medium text-[var(--mu)]">
              Monitored sources
            </div>
            <div className="flex flex-col gap-[8px]">
              {state.sources.map((src) => (
                <div
                  key={src.id}
                  className="flex items-center gap-[10px] rounded-[14px] bg-[var(--bg)] px-[12px] py-[10px]"
                >
                  <input
                    type="checkbox"
                    checked={src.enabled}
                    onChange={() => onToggleSource(src.id)}
                    aria-label={`Toggle ${src.name}`}
                    className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-[var(--pr)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-medium text-[var(--tx)]">
                      {src.name}
                    </div>
                    <div className="truncate text-[12px] text-[var(--mu)]">
                      {formatHostname(src.url)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteSource(src.id)}
                    className="shrink-0 cursor-pointer border-0 bg-transparent px-[4px] text-[12.5px] text-[var(--mu)] underline hover:text-[var(--rd)]"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            <details className="mt-[12px]">
              <summary className="cursor-pointer py-[6px] text-[14px] font-semibold text-[var(--pr)]">
                + Add a source URL
              </summary>
              <div className="mt-[6px] flex flex-col gap-[8px]">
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
                  className="cursor-pointer rounded-[14px] border-0 bg-[var(--pr)] p-[10px] text-[14px] font-semibold text-[var(--pt)] transition-all duration-150 hover:opacity-95 active:scale-[0.97]"
                >
                  Add source
                </button>
              </div>
            </details>

            <div className="mt-[16px] border-t border-[var(--bd)] pt-[14px]">
              <div className="mb-[8px] flex items-center justify-between gap-[8px]">
                <span className="text-[13px] font-medium text-[var(--mu)]">
                  Recent searches
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRunScan}
                  className="cursor-pointer rounded-[10px] border-0 bg-[var(--pl)] px-[12px] py-[6px] text-[12.5px] font-semibold text-[var(--pr)] transition-all duration-150 hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? 'Searching…' : 'Run search now'}
                </button>
              </div>
              {runs.length === 0 ? (
                <p className="m-0 text-[13px] text-[var(--mu)]">
                  Automatic search checks your enabled sources on your schedule. No runs recorded yet.
                </p>
              ) : (
                <div className="flex flex-col gap-[6px]">
                  {runs.slice(0, 4).map((run) => (
                    <div
                      key={run.id}
                      className="rounded-[12px] bg-[var(--bg)] px-[12px] py-[8px] text-[12.5px]"
                    >
                      <div className="flex items-center justify-between gap-[8px] font-medium text-[var(--tx)]">
                        <span>
                          {run.status === 'ok'
                            ? `${run.newCount} new · ${run.officialCount} official`
                            : 'Search failed'}
                        </span>
                        <span className="tabular-nums text-[var(--mu)]">
                          {new Date(run.finishedAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <div className="mt-[2px] text-[var(--mu)]">
                        {run.status === 'ok'
                          ? `${run.trigger === 'scheduled' ? 'Automatic' : 'Manual'} · ${run.duplicatesRemoved} duplicates removed`
                          : run.error || 'Could not reach discovery service.'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-[16px] flex gap-[10px]">
            <button
              type="button"
              onClick={handleReset}
              className={`flex-1 cursor-pointer rounded-[16px] border-[1.5px] p-[15px] text-center text-[16px] font-semibold transition-all duration-150 active:scale-[0.97] ${
                confirmReset
                  ? 'border-[var(--rd)] bg-[var(--rd)]/10 text-[var(--rd)]'
                  : 'border-[var(--bd)] bg-transparent text-[var(--tx)] hover:bg-[var(--s2)]'
              }`}
            >
              {confirmReset ? 'Tap again to erase all data' : 'Reset everything'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
