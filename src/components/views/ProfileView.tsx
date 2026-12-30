import { useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bell,
  Bot,
  Briefcase,
  ChevronRight,
  Download,
  FileText,
  Globe,
  GraduationCap,
  Link2,
  ListPlus,
  Pencil,
  Pin,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  User,
  Users,
  Clock,
  BookOpen,
  X,
} from 'lucide-react';
import {
  CADENCE_OPTIONS,
  DESTINATIONS,
  DOMAINS,
  FUNDING_OPTIONS,
  KINDS,
  LEVELS,
  PROFILE_SECTIONS,
  WORK_MODE_OPTIONS,
  WRITING_TONE_OPTIONS,
} from '../../constants/vigil';
import type {
  AutomationJobSummary,
  AutomationMode,
  AutomationStatusResponse,
  AwardRecord,
  DiscoveryRunLog,
  DiscoverySource,
  EssaySnippet,
  FundingPref,
  NotificationDeliveryStatus,
  RefereeRecord,
  SearchCadence,
  ThemeMode,
  VigilState,
  WorkModePref,
  WritingTone,
} from '../../types/vigil';
import {
  formatHostname,
  initialsFromName,
  isSafeHttpsUrl,
  normalizeHttpsUrl,
  profileCompletion,
} from '../../utils/vigil';
import {
  exportVigilBackup,
  parseVigilBackup,
  type ParsedVigilBackup,
} from '../../utils/backup';
import {
  aiRewriteProfile,
  aiWriteField,
  parseProfileDocumentFile,
} from '../../services/vigilService';
import { AiWriteButton } from '../ui/AiWriteButton';
import { ChipGroup } from '../ui/ChipGroup';
import { ClearableInput } from '../ui/ClearableInput';
import { CopyButton } from '../ui/CopyButton';
import { CustomSelect } from '../ui/CustomSelect';
import { RunTimelineInspector } from '../ui/RunTimelineInspector';
import { Stepper } from '../ui/Stepper';
import { ToggleSwitch } from '../ui/ToggleSwitch';

type ProfilePageKey =
  | null
  | 'identity'
  | 'academics'
  | 'links'
  | 'context'
  | 'custom'
  | 'essays'
  | 'referees'
  | 'awards'
  | 'files'
  | 'autofill'
  | 'sources'
  | 'matching'
  | 'preferences';

interface ProfileViewProps {
  state: VigilState;
  runs: DiscoveryRunLog[];
  automation: AutomationStatusResponse | null;
  autoSearch: boolean;
  onToggleAutoSearch: (enabled: boolean) => void;
  autoRunWhenReady: boolean;
  onToggleAutoRun: (enabled: boolean) => void;
  autoApplyOnDiscover: boolean;
  onToggleAutoApplyOnDiscover: (enabled: boolean) => void;
  autoApplyMode: 'fill_and_review' | 'submit_approved';
  onSetAutoApplyMode: (mode: 'fill_and_review' | 'submit_approved') => void;
  autoApplyMaxPerRun: number;
  onSetAutoApplyMaxPerRun: (count: number) => void;
  onAddVariant: (key: string, label: string, value: string) => void;
  onDeleteVariant: (id: string) => void;
  onDispatchJob: (jobId: string) => Promise<void>;
  onRetryJob: (jobId: string, mode?: AutomationMode) => Promise<void>;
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
  onToggleMulti: (field: 'kinds' | 'dest' | 'domains', value: string) => void;
  onSetLevel: (level: string) => void;
  onSetWorkMode: (mode: WorkModePref) => void;
  onSetFundingPref: (pref: FundingPref) => void;
  onUpdateExcludeKeywords: (val: string) => void;
  onToggleStrictMatch: (enabled: boolean) => void;
  onToggleOfficialOnly: (enabled: boolean) => void;
  onUpdateQuery: (value: string) => void;
  onSetCap: (cap: number) => void;
  onSetTime: (time: string) => void;
  onToggleNotif: () => void;
  onSetTheme: (theme: ThemeMode) => void;
  onSetWritingTone: (tone: WritingTone) => void;
  onUpdateWritingStyleNote: (note: string) => void;
  onApplyParsedProfile: (
    fields: Record<string, string>,
    awards: Array<{ title: string; issuer: string; year: string; note: string }>
  ) => void;
  onImportBackup: (nextState: VigilState, mode: 'replace' | 'merge') => void;
  onResetAll: () => void;
  onNotify: (message: string) => void;
  unreadCount: number;
  onOpenInbox: () => void;
  notificationDelivery?: NotificationDeliveryStatus | null;
  onSendTestPush?: () => Promise<void>;
  onUpdateTaste?: (taste: NonNullable<VigilState['taste']>) => void;
}

const APPEARANCE_SELECT_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'auto', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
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

const PAGE_TITLES: Record<Exclude<ProfilePageKey, null>, string> = {
  identity: 'Personal & location',
  academics: 'Academics',
  links: 'Links & portfolio',
  context: 'Background & goals',
  custom: 'Custom details',
  essays: 'Essay snippets',
  referees: 'Referees',
  awards: 'Awards',
  files: 'Files',
  autofill: 'Form auto-fill',
  sources: 'Search sources',
  matching: 'Matching rules',
  preferences: 'Schedule & app',
};

interface DirectoryRowDef {
  key: Exclude<ProfilePageKey, null>;
  label: string;
  meta: string;
  Icon: typeof User;
}

export function ProfileView({
  state,
  runs,
  automation,
  autoSearch,
  onToggleAutoSearch,
  autoRunWhenReady,
  onToggleAutoRun,
  autoApplyOnDiscover,
  onToggleAutoApplyOnDiscover,
  autoApplyMode,
  onSetAutoApplyMode,
  autoApplyMaxPerRun,
  onSetAutoApplyMaxPerRun,
  onAddVariant,
  onDeleteVariant,
  onDispatchJob,
  onRetryJob,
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
  onSetWorkMode,
  onSetFundingPref,
  onUpdateExcludeKeywords,
  onToggleStrictMatch,
  onToggleOfficialOnly,
  onUpdateTaste,
  onUpdateQuery,
  onSetCap,
  onSetTime,
  onToggleNotif,
  onSetTheme,
  onSetWritingTone,
  onUpdateWritingStyleNote,
  onApplyParsedProfile,
  onImportBackup,
  onResetAll,
  onNotify,
  unreadCount,
  onOpenInbox,
  notificationDelivery,
  onSendTestPush,
}: ProfileViewProps) {
  const [activePage, setActivePage] = useState<ProfilePageKey>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Alternate values (variants) inline add form
  const [addingVariantKey, setAddingVariantKey] = useState<string | null>(null);
  const [variantLabel, setVariantLabel] = useState('');
  const [variantValue, setVariantValue] = useState('');

  // Custom detail form
  const [showExtraForm, setShowExtraForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newValue, setNewValue] = useState('');

  // Vault: Essays
  const [showEssayForm, setShowEssayForm] = useState(false);
  const [editingEssayId, setEditingEssayId] = useState<string | null>(null);
  const [editingEssayIsSample, setEditingEssayIsSample] = useState(false);
  const [essayTitle, setEssayTitle] = useState('');
  const [essayBody, setEssayBody] = useState('');
  const [expandedEssays, setExpandedEssays] = useState<Record<string, boolean>>({});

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

  // CV / transcript auto-fill
  const cvInputRef = useRef<HTMLInputElement>(null);
  const [cvBusy, setCvBusy] = useState(false);
  const [parsedCv, setParsedCv] = useState<{
    documentType: string;
    summary: string;
    fields: Record<string, string>;
    awards: Array<{ title: string; issuer: string; year: string; note: string }>;
    selectedFields: Record<string, boolean>;
    selectedAwards: Record<number, boolean>;
  } | null>(null);

  // Local JSON backup / restore
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [pendingBackup, setPendingBackup] = useState<ParsedVigilBackup | null>(null);

  // Auto-apply debug disclosures
  const [expandedJobDebug, setExpandedJobDebug] = useState<Record<string, boolean>>({});
  const [inspectedJobId, setInspectedJobId] = useState<string | undefined>(undefined);

  // Sources
  const [showSourceForm, setShowSourceForm] = useState(false);
  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');

  // Human-sounding AI writer state
  const [aiBusyKey, setAiBusyKey] = useState<string | null>(null);
  const [profileRewriteBusy, setProfileRewriteBusy] = useState(false);
  const [profileDraft, setProfileDraft] = useState<{
    fields: Record<string, string>;
    extra: Array<{ id: string; l: string; v: string }>;
    selectedFields: Record<string, boolean>;
    selectedExtra: Record<string, boolean>;
  } | null>(null);

  const AI_WRITABLE_PROFILE_KEYS = new Set([
    'bio',
    'experience',
    'careerGoals',
    'skills',
    'interests',
    'financialNeed',
    'availability',
    'testScores',
  ]);

  const PROFILE_KEY_LABELS: Record<string, string> = {
    name: 'Full name',
    email: 'Email',
    phone: 'Phone',
    country: 'Country',
    city: 'City',
    address: 'Address',
    nationality: 'Nationality',
    dob: 'Date of birth',
    languages: 'Languages',
    school: 'School / university',
    course: 'Program / major',
    gpa: 'GPA / grade',
    gradYear: 'Graduation year',
    testScores: 'Test scores',
    linkedin: 'LinkedIn',
    github: 'GitHub',
    portfolio: 'Portfolio',
    bio: 'Bio / summary',
    experience: 'Projects, leadership & experience',
    careerGoals: 'Career goals',
    skills: 'Skills',
    interests: 'Interests',
    financialNeed: 'Financial need',
    availability: 'Availability',
  };

  const handleAiProfileField = async (key: string, label: string, currentValue: string) => {
    setAiBusyKey(`p:${key}`);
    try {
      const text = await aiWriteField({
        state,
        fieldLabel: label,
        fieldKey: key,
        fieldType: key === 'bio' || key === 'careerGoals' || key === 'experience' ? 'textarea' : 'text',
        currentValue,
      });
      onUpdateProfile(key, text);
      onNotify(currentValue.trim() ? `${label} rewritten.` : `${label} drafted.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not write that field.');
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleAiExtraField = async (id: string, label: string, currentValue: string) => {
    setAiBusyKey(`e:${id}`);
    try {
      const text = await aiWriteField({
        state,
        fieldLabel: label,
        fieldType: currentValue.length > 70 ? 'textarea' : 'text',
        currentValue,
      });
      onUpdateExtra(id, text);
      onNotify(currentValue.trim() ? `${label} rewritten.` : `${label} drafted.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not write that detail.');
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleAiEssay = async () => {
    const label = essayTitle.trim() || 'Application essay snippet';
    setAiBusyKey('essay');
    try {
      const text = await aiWriteField({
        state,
        fieldLabel: label,
        fieldType: 'textarea',
        currentValue: essayBody,
      });
      setEssayBody(text);
      onNotify(essayBody.trim() ? 'Essay rewritten.' : 'Essay drafted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not write essay.');
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleRewriteWholeProfile = async () => {
    setProfileRewriteBusy(true);
    try {
      const res = await aiRewriteProfile(state);
      const selectedFields: Record<string, boolean> = {};
      Object.keys(res.fields).forEach((k) => {
        selectedFields[k] = true;
      });
      const selectedExtra: Record<string, boolean> = {};
      res.extra.forEach((item) => {
        selectedExtra[item.id] = true;
      });
      if (Object.keys(res.fields).length === 0 && res.extra.length === 0) {
        onNotify('Your profile already looks clean.');
        return;
      }
      setProfileDraft({
        fields: res.fields,
        extra: res.extra,
        selectedFields,
        selectedExtra,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not rewrite profile.');
    } finally {
      setProfileRewriteBusy(false);
    }
  };

  const handleApplyProfileDraft = () => {
    if (!profileDraft) return;
    let applied = 0;
    for (const [k, v] of Object.entries(profileDraft.fields)) {
      if (profileDraft.selectedFields[k]) {
        onUpdateProfile(k, v);
        applied += 1;
      }
    }
    for (const item of profileDraft.extra) {
      if (profileDraft.selectedExtra[item.id]) {
        onUpdateExtra(item.id, item.v);
        applied += 1;
      }
    }
    setProfileDraft(null);
    if (applied > 0) {
      onNotify(`Updated ${applied} profile section${applied === 1 ? '' : 's'}.`);
    }
  };

  const handleCvFileChange = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setCvBusy(true);
    try {
      const result = await parseProfileDocumentFile(file);
      const fieldEntries = Object.entries(result.fields || {}).filter(
        ([, v]) => typeof v === 'string' && v.trim()
      );
      const cleanAwards = (result.awards || []).filter((a) => a && a.title?.trim());
      if (fieldEntries.length === 0 && cleanAwards.length === 0) {
        onNotify('No profile fields found in that document.');
        return;
      }
      const selectedFields: Record<string, boolean> = {};
      for (const [k] of fieldEntries) {
        // Default-check only blank profile fields so existing info is never overwritten silently
        selectedFields[k] = !(state.p[k] || '').trim();
      }
      const selectedAwards: Record<number, boolean> = {};
      const existingAwardTitles = new Set(
        state.awards.map((a) => a.title.trim().toLowerCase())
      );
      cleanAwards.forEach((a, idx) => {
        selectedAwards[idx] = !existingAwardTitles.has(a.title.trim().toLowerCase());
      });
      setParsedCv({
        documentType: result.documentType || 'cv',
        summary: result.summary || `Found ${fieldEntries.length} fields and ${cleanAwards.length} awards.`,
        fields: Object.fromEntries(fieldEntries),
        awards: cleanAwards,
        selectedFields,
        selectedAwards,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not read that document.');
    } finally {
      setCvBusy(false);
      if (cvInputRef.current) cvInputRef.current.value = '';
    }
  };

  const handleApplyParsedCv = () => {
    if (!parsedCv) return;
    const fieldsToApply: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsedCv.fields)) {
      if (parsedCv.selectedFields[k] && v.trim()) {
        fieldsToApply[k] = v.trim();
      }
    }
    const awardsToApply = parsedCv.awards.filter((_, idx) => Boolean(parsedCv.selectedAwards[idx]));
    if (Object.keys(fieldsToApply).length === 0 && awardsToApply.length === 0) {
      onNotify('Select at least one field or award to apply.');
      return;
    }
    onApplyParsedProfile(fieldsToApply, awardsToApply);
    setParsedCv(null);
  };

  const handleExportBackup = () => {
    try {
      const filename = exportVigilBackup(state);
      onNotify(`Saved ${filename}`);
    } catch {
      onNotify('Could not export backup.');
    }
  };

  const handleBackupFileChange = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = parseVigilBackup(raw);
      setPendingBackup(parsed);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not read backup file.');
    } finally {
      if (backupInputRef.current) backupInputRef.current.value = '';
    }
  };

  const handleConfirmImportBackup = (mode: 'replace' | 'merge') => {
    if (!pendingBackup) return;
    onImportBackup(pendingBackup.state, mode);
    setPendingBackup(null);
  };

  const completion = profileCompletion(state);
  const activeSourcesCount = state.sources.filter((s) => s.enabled).length;
  const visibleJobs = (automation?.jobs || []).filter((j) => j.status !== 'cancelled');
  const activeJobCount = visibleJobs.filter(
    (j) => j.status === 'scheduled' || j.status === 'running'
  ).length;
  const profileSubtitle =
    state.p.email?.trim() ||
    [state.p.course, state.p.school].filter(Boolean).join(' · ') ||
    'Not set';

  const sectionCount = (id: string) => {
    const sec = PROFILE_SECTIONS.find((s) => s.id === id);
    if (!sec) return '';
    const filled = sec.fields.filter((f) => Boolean((state.p[f.key] || '').trim())).length;
    return filled === sec.fields.length ? 'Complete' : `${filled}/${sec.fields.length}`;
  };

  const openPage = (page: Exclude<ProfilePageKey, null>) => {
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    setActivePage(null);
    setConfirmReset(false);
    setAddingVariantKey(null);
    setVariantLabel('');
    setVariantValue('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetVariantForm = () => {
    setAddingVariantKey(null);
    setVariantLabel('');
    setVariantValue('');
  };

  const handleSaveVariant = (key: string) => {
    const v = variantValue.trim();
    if (!v) {
      onNotify('Enter a value to save.');
      return;
    }
    const l = variantLabel.trim() || 'Alternate';
    onAddVariant(key, l, v);
    resetVariantForm();
  };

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
    setEditingEssayIsSample(false);
    setShowEssayForm(false);
  };

  const handleSaveEssay = () => {
    const t = essayTitle.trim();
    const b = essayBody.trim();
    if (!t || !b) {
      onNotify('Add both a title and text.');
      return;
    }
    if (editingEssayId) {
      onUpdateEssay(editingEssayId, { title: t, body: b, isSample: editingEssayIsSample });
    } else {
      onAddEssay({ title: t, body: b, isSample: false });
    }
    resetEssayForm();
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
      onNotify('Add an award title.');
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

  const directoryGroups: Array<{ label: string; rows: DirectoryRowDef[] }> = [
    {
      label: 'Profile',
      rows: [
        { key: 'identity', label: 'Personal & location', meta: sectionCount('identity'), Icon: User },
        { key: 'academics', label: 'Academics', meta: sectionCount('academics'), Icon: GraduationCap },
        { key: 'links', label: 'Links & portfolio', meta: sectionCount('links'), Icon: Link2 },
        { key: 'context', label: 'Background & goals', meta: sectionCount('context'), Icon: Briefcase },
        { key: 'custom', label: 'Custom details', meta: String(state.extra.length), Icon: ListPlus },
      ],
    },
    {
      label: 'Vault',
      rows: [
        { key: 'essays', label: 'Essay snippets', meta: String(state.essays.length), Icon: BookOpen },
        { key: 'referees', label: 'Referees', meta: String(state.referees.length), Icon: Users },
        { key: 'awards', label: 'Awards', meta: String(state.awards.length), Icon: Award },
        { key: 'files', label: 'Files', meta: String(state.docs.length), Icon: FileText },
      ],
    },
    {
      label: 'Automation',
      rows: [
        {
          key: 'autofill',
          label: 'Form auto-fill',
          meta: activeJobCount > 0 ? `${activeJobCount} active` : autoRunWhenReady ? 'On' : 'Off',
          Icon: Bot,
        },
        { key: 'sources', label: 'Search sources', meta: `${activeSourcesCount} active`, Icon: Globe },
      ],
    },
    {
      label: 'Preferences',
      rows: [
        { key: 'matching', label: 'Matching rules', meta: `${state.minMatch}%+`, Icon: SlidersHorizontal },
        {
          key: 'preferences',
          label: 'Schedule & app',
          meta: !autoSearch
            ? 'Paused'
            : state.cadence === 'hourly' || state.cadence === 'every_3h' || state.cadence === 'every_6h'
              ? CADENCE_OPTIONS.find((c) => c.key === state.cadence)?.label || 'Hourly'
              : `${CADENCE_OPTIONS.find((c) => c.key === state.cadence)?.label || 'Daily'} · ${state.time}`,
          Icon: Clock,
        },
      ],
    },
  ];

  const cadenceOptions = CADENCE_OPTIONS.map((opt) => ({
    value: opt.key,
    label: opt.label,
  }));

  // Sub-page view
  if (activePage) {
    const profileSection = PROFILE_SECTIONS.find((s) => s.id === activePage);

    return (
      <div key={`profile-${activePage}`} className="anim-subpage-in mx-auto max-w-[700px]">
        <div className="mb-[16px]">
          <button
            type="button"
            onClick={goBack}
            className="vigil-press mb-[10px] inline-flex min-h-[34px] cursor-pointer items-center gap-[5px] border-0 bg-transparent p-0 text-[13.5px] font-medium text-[var(--mu)] hover:text-[var(--tx)]"
          >
            <ArrowLeft className="h-[15px] w-[15px]" />
            <span>Profile</span>
          </button>
          <h1 className="font-display text-[25px] font-bold tracking-[-0.025em] text-[var(--tx)] sm:text-[28px]">
            {PAGE_TITLES[activePage]}
          </h1>
        </div>

        {/* Dynamic Profile Sections (Personal, Academics, Links, Context) */}
        {profileSection && (
          <div className="vigil-card rounded-[22px] p-[18px] sm:p-[22px]">
            <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
              {profileSection.fields.map((field) => {
                const fieldVariants = (state.variants || []).filter(
                  (v) => v.key === field.key
                );
                const isAddingHere = addingVariantKey === field.key;
                return (
                  <div
                    key={field.key}
                    className={field.half ? 'sm:col-span-1' : 'sm:col-span-2'}
                  >
                    <div className="mb-[5px] flex items-center justify-between gap-[8px]">
                      <label className="block truncate text-[12.5px] font-medium text-[var(--mu)]">
                        {field.label}
                      </label>
                      <div className="flex shrink-0 items-center gap-[8px]">
                        {AI_WRITABLE_PROFILE_KEYS.has(field.key) && (
                          <AiWriteButton
                            hasValue={Boolean((state.p[field.key] || '').trim())}
                            busy={aiBusyKey === `p:${field.key}`}
                            disabled={aiBusyKey !== null && aiBusyKey !== `p:${field.key}`}
                            onClick={() =>
                              void handleAiProfileField(
                                field.key,
                                field.label,
                                state.p[field.key] || ''
                              )
                            }
                          />
                        )}
                        {field.allowMultiple && !isAddingHere && (
                          <button
                            type="button"
                            onClick={() => {
                              setAddingVariantKey(field.key);
                              setVariantLabel('');
                              setVariantValue('');
                            }}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-[3px] border-0 bg-transparent p-0 text-[12px] font-medium text-[var(--pr)] opacity-85 transition-opacity hover:opacity-100"
                          >
                            <Plus className="h-[12px] w-[12px]" />
                            Add another
                          </button>
                        )}
                      </div>
                    </div>
                    <ClearableInput
                      type={field.type || 'text'}
                      multiline={field.multiline}
                      minHeight={field.multiline ? 92 : undefined}
                      value={state.p[field.key] || ''}
                      onChange={(v) => onUpdateProfile(field.key, v)}
                      placeholder={field.placeholder || ''}
                    />
                    {fieldVariants.length > 0 && (
                      <div className="mt-[6px] flex flex-col divide-y divide-[var(--bd)] rounded-[10px] border border-[var(--bd)] bg-[var(--bg)]/60 px-[12px]">
                        {fieldVariants.map((variant) => (
                          <div
                            key={variant.id}
                            className="flex items-start justify-between gap-[10px] py-[8px]"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="block text-[11.5px] font-semibold text-[var(--mu)]">
                                {variant.label}
                              </span>
                              <span className="mt-[1px] block text-[13px] leading-[1.42] text-[var(--tx)] [overflow-wrap:anywhere]">
                                {variant.value}
                              </span>
                            </div>
                            <button
                              type="button"
                              aria-label={`Remove ${variant.label}`}
                              onClick={() => onDeleteVariant(variant.id)}
                              className="flex h-[28px] w-[28px] shrink-0 cursor-pointer items-center justify-center rounded-[7px] border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--rd)]"
                            >
                              <Trash2 className="h-[13px] w-[13px]" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {isAddingHere && (
                      <div className="anim-panel-in mt-[8px] flex flex-col gap-[8px] rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] p-[10px]">
                        <ClearableInput
                          value={variantLabel}
                          onChange={setVariantLabel}
                          placeholder={
                            field.key === 'email'
                              ? 'Label (e.g. School email)'
                              : `Label (e.g. Alternate ${field.label.toLowerCase()})`
                          }
                        />
                        <ClearableInput
                          type={field.type || 'text'}
                          multiline={field.multiline}
                          minHeight={field.multiline ? 72 : undefined}
                          value={variantValue}
                          onChange={setVariantValue}
                          placeholder={field.placeholder || `Value for ${field.label.toLowerCase()}`}
                        />
                        <div className="flex justify-end gap-[6px]">
                          <button
                            type="button"
                            onClick={resetVariantForm}
                            className="vigil-press min-h-[34px] cursor-pointer rounded-[8px] border border-[var(--bd)] bg-[var(--s)] px-[12px] text-[12.5px] font-semibold text-[var(--tx)]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveVariant(field.key)}
                            className="vigil-press min-h-[34px] cursor-pointer rounded-[8px] border-0 bg-[var(--pr)] px-[13px] text-[12.5px] font-semibold text-[var(--pt)]"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Custom Details */}
        {activePage === 'custom' && (
          <div className="vigil-card rounded-[22px] p-[18px] sm:p-[22px]">
            <div className="mb-[14px] flex items-center justify-between gap-[10px]">
              <span className="tabular-nums text-[13px] font-medium text-[var(--mu)]">
                {state.extra.length} saved
              </span>
              {!showExtraForm && (
                <button
                  type="button"
                  onClick={() => setShowExtraForm(true)}
                  className="vigil-press inline-flex min-h-[36px] cursor-pointer items-center gap-[5px] rounded-[9px] border border-[var(--bd)] bg-[var(--s)] px-[12px] text-[13px] font-semibold text-[var(--tx)] hover:border-[var(--bd-strong)]"
                >
                  <Plus className="h-[14px] w-[14px]" />
                  Add
                </button>
              )}
            </div>

            {state.extra.length > 0 && (
              <div className="mb-[14px] flex flex-col gap-[12px]">
                {state.extra.map((item) => (
                  <div key={item.id}>
                    <div className="mb-[5px] flex items-center justify-between gap-[8px] text-[12.5px] font-medium text-[var(--mu)]">
                      <span className="min-w-0 truncate">{item.l}</span>
                      <div className="flex shrink-0 items-center gap-[8px]">
                        <AiWriteButton
                          hasValue={Boolean(item.v.trim())}
                          busy={aiBusyKey === `e:${item.id}`}
                          disabled={aiBusyKey !== null && aiBusyKey !== `e:${item.id}`}
                          onClick={() => void handleAiExtraField(item.id, item.l, item.v)}
                        />
                        <button
                          type="button"
                          onClick={() => onDeleteExtra(item.id)}
                          className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-medium text-[var(--mu)] hover:text-[var(--rd)]"
                        >
                          Remove
                        </button>
                      </div>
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
              <div className="anim-panel-in flex flex-col gap-[10px] rounded-[12px] border border-[var(--bd)] bg-[var(--bg)] p-[14px]">
                <ClearableInput
                  value={newLabel}
                  onChange={setNewLabel}
                  placeholder="Label (e.g. Student ID)"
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
                    className="vigil-press min-h-[38px] cursor-pointer rounded-[9px] border border-[var(--bd)] bg-[var(--s)] px-[14px] text-[13px] font-semibold text-[var(--tx)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveExtra}
                    className="vigil-press min-h-[38px] cursor-pointer rounded-[9px] border-0 bg-[var(--pr)] px-[15px] text-[13px] font-semibold text-[var(--pt)]"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}

            {state.extra.length === 0 && !showExtraForm && (
              <p className="m-0 py-[18px] text-center text-[13.5px] text-[var(--mu)]">
                No custom details saved.
              </p>
            )}
          </div>
        )}

        {/* Essays */}
        {activePage === 'essays' && (
          <div className="flex flex-col gap-[14px]">
            <div className="vigil-card rounded-[22px] p-[18px] sm:p-[22px]">
              <div className="mb-[10px] flex items-baseline justify-between gap-[8px]">
                <h2 className="font-display text-[15.5px] font-semibold text-[var(--tx)]">
                  AI writing voice
                </h2>
                <span className="text-[12px] text-[var(--mu)]">
                  {state.essays.filter((e) => e.isSample).length} pinned sample
                  {state.essays.filter((e) => e.isSample).length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="no-scrollbar flex gap-[6px] overflow-x-auto pb-[2px]">
                {WRITING_TONE_OPTIONS.map((opt) => {
                  const active = (state.writingTone || 'natural') === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => onSetWritingTone(opt.key)}
                      className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-[13px] text-[12.5px] font-medium transition-colors ${
                        active
                          ? 'border-[var(--pr)] bg-[var(--pr)] text-[var(--pt)]'
                          : 'border-[var(--bd)] bg-[var(--bg)] text-[var(--mu)] hover:text-[var(--tx)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <p className="m-0 mt-[8px] text-[12.5px] text-[var(--mu)]">
                {
                  (
                    WRITING_TONE_OPTIONS.find(
                      (o) => o.key === (state.writingTone || 'natural')
                    ) || WRITING_TONE_OPTIONS[0]
                  ).description
                }
              </p>
              <div className="mt-[12px]">
                <label className="mb-[5px] block text-[12px] font-medium text-[var(--mu)]">
                  Optional style note
                </label>
                <ClearableInput
                  value={state.writingStyleNote || ''}
                  onChange={onUpdateWritingStyleNote}
                  placeholder="e.g., short sentences, direct, mention embedded systems"
                  ariaLabel="Writing style note"
                />
              </div>
            </div>

            <div className="vigil-card rounded-[22px] p-[18px] sm:p-[22px]">
              <div className="mb-[14px] flex items-center justify-between gap-[10px]">
                <span className="tabular-nums text-[13px] font-medium text-[var(--mu)]">
                  {state.essays.length} saved
                </span>
                {!showEssayForm && (
                  <button
                    type="button"
                    onClick={() => {
                      resetEssayForm();
                      setShowEssayForm(true);
                    }}
                    className="vigil-press inline-flex min-h-[36px] cursor-pointer items-center gap-[5px] rounded-full border border-[var(--bd)] bg-[var(--s)] px-[13px] text-[13px] font-semibold text-[var(--tx)] hover:border-[var(--bd-strong)]"
                  >
                    <Plus className="h-[14px] w-[14px]" />
                    New
                  </button>
                )}
              </div>

              {showEssayForm && (
                <div className="anim-panel-in mb-[14px] flex flex-col gap-[10px] rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-[14px]">
                  <ClearableInput
                    value={essayTitle}
                    onChange={setEssayTitle}
                    placeholder="Title"
                  />
                  <div>
                    <div className="mb-[5px] flex items-center justify-between gap-[8px]">
                      <span className="text-[12px] font-medium text-[var(--mu)]">Body</span>
                      <AiWriteButton
                        hasValue={Boolean(essayBody.trim())}
                        busy={aiBusyKey === 'essay'}
                        disabled={aiBusyKey !== null && aiBusyKey !== 'essay'}
                        onClick={() => void handleAiEssay()}
                      />
                    </div>
                    <ClearableInput
                      multiline
                      minHeight={116}
                      value={essayBody}
                      onChange={setEssayBody}
                      placeholder="Write once, reuse across applications."
                    />
                  </div>
                  <div className="flex justify-end gap-[8px]">
                    <button
                      type="button"
                      onClick={resetEssayForm}
                      className="vigil-press min-h-[38px] cursor-pointer rounded-full border border-[var(--bd)] bg-[var(--s)] px-[15px] text-[13px] font-semibold text-[var(--tx)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEssay}
                      className="vigil-press min-h-[38px] cursor-pointer rounded-full border-0 bg-[var(--pr)] px-[16px] text-[13px] font-semibold text-[var(--pt)]"
                    >
                      {editingEssayId ? 'Update' : 'Save'}
                    </button>
                  </div>
                </div>
              )}

              {state.essays.length === 0 && !showEssayForm ? (
                <p className="m-0 py-[18px] text-center text-[13.5px] text-[var(--mu)]">
                  No essay snippets yet.
                </p>
              ) : (
                <div className="flex flex-col divide-y divide-[var(--bd)]">
                  {state.essays.map((essay) => {
                    const isLong = essay.body.length > 220;
                    const isExpanded = Boolean(expandedEssays[essay.id]);
                    return (
                      <div key={essay.id} className="py-[14px] first:pt-0 last:pb-0">
                        <div className="mb-[5px] flex items-start justify-between gap-[8px]">
                          <div className="min-w-0 flex-1 pt-[2px]">
                            <b className="text-[14.5px] font-semibold leading-[1.35] text-[var(--tx)] [overflow-wrap:anywhere]">
                              {essay.title}
                            </b>
                            {essay.isSample && (
                              <span className="ml-[8px] text-[11.5px] font-semibold text-[var(--pr)]">
                                · Voice sample
                              </span>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-[4px]">
                            <button
                              type="button"
                              aria-label={essay.isSample ? `Unpin ${essay.title} as voice sample` : `Pin ${essay.title} as voice sample`}
                              title={essay.isSample ? 'Pinned as AI voice sample' : 'Use as AI voice sample'}
                              onClick={() =>
                                onUpdateEssay(essay.id, {
                                  title: essay.title,
                                  body: essay.body,
                                  isSample: !essay.isSample,
                                })
                              }
                              className={`flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full border-0 transition-colors ${
                                essay.isSample
                                  ? 'bg-[var(--pl)] text-[var(--pr)]'
                                  : 'bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]'
                              }`}
                            >
                              <Pin className="h-[13.5px] w-[13.5px]" />
                            </button>
                            <CopyButton
                              value={essay.body}
                              onError={() => onNotify('Copy blocked. Select text manually.')}
                            />
                            <button
                              type="button"
                              aria-label={`Edit ${essay.title}`}
                              onClick={() => {
                                setEditingEssayId(essay.id);
                                setEditingEssayIsSample(Boolean(essay.isSample));
                                setEssayTitle(essay.title);
                                setEssayBody(essay.body);
                                setShowEssayForm(true);
                              }}
                              className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[7px] border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]"
                            >
                              <Pencil className="h-[14px] w-[14px]" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove ${essay.title}`}
                              onClick={() => onDeleteEssay(essay.id)}
                              className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[7px] border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--rd)]"
                            >
                              <Trash2 className="h-[14px] w-[14px]" />
                            </button>
                          </div>
                        </div>
                        <p
                          className={`m-0 max-w-[65ch] whitespace-pre-wrap text-[13.5px] leading-[1.58] text-[var(--mu)] [overflow-wrap:anywhere] ${
                            isLong && !isExpanded ? 'line-clamp-3' : ''
                          }`}
                        >
                          {essay.body}
                        </p>
                        {isLong && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedEssays((prev) => ({
                                ...prev,
                                [essay.id]: !isExpanded,
                              }))
                            }
                            className="mt-[5px] cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-semibold text-[var(--pr)] hover:underline"
                          >
                            {isExpanded ? 'Show less' : 'Show more'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Referees */}
        {activePage === 'referees' && (
          <div className="vigil-card rounded-[22px] p-[18px] sm:p-[22px]">
            <div className="mb-[14px] flex items-center justify-between gap-[10px]">
              <span className="tabular-nums text-[13px] font-medium text-[var(--mu)]">
                {state.referees.length} saved
              </span>
              {!showRefForm && (
                <button
                  type="button"
                  onClick={() => {
                    resetRefForm();
                    setShowRefForm(true);
                  }}
                  className="vigil-press inline-flex min-h-[36px] cursor-pointer items-center gap-[5px] rounded-[9px] border border-[var(--bd)] bg-[var(--s)] px-[12px] text-[13px] font-semibold text-[var(--tx)] hover:border-[var(--bd-strong)]"
                >
                  <Plus className="h-[14px] w-[14px]" />
                  New
                </button>
              )}
            </div>

            {showRefForm && (
              <div className="anim-panel-in mb-[14px] flex flex-col gap-[10px] rounded-[12px] border border-[var(--bd)] bg-[var(--bg)] p-[14px]">
                <ClearableInput value={refName} onChange={setRefName} placeholder="Full name" />
                <div className="grid grid-cols-1 gap-[10px] sm:grid-cols-2">
                  <ClearableInput value={refRole} onChange={setRefRole} placeholder="Role & school" />
                  <ClearableInput value={refRelation} onChange={setRefRelation} placeholder="Relationship" />
                </div>
                <ClearableInput type="email" value={refEmail} onChange={setRefEmail} placeholder="Email address" />
                <div className="flex justify-end gap-[8px]">
                  <button
                    type="button"
                    onClick={resetRefForm}
                    className="vigil-press min-h-[38px] cursor-pointer rounded-[9px] border border-[var(--bd)] bg-[var(--s)] px-[14px] text-[13px] font-semibold text-[var(--tx)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveReferee}
                    className="vigil-press min-h-[38px] cursor-pointer rounded-[9px] border-0 bg-[var(--pr)] px-[15px] text-[13px] font-semibold text-[var(--pt)]"
                  >
                    {editingRefId ? 'Update' : 'Save'}
                  </button>
                </div>
              </div>
            )}

            {state.referees.length === 0 && !showRefForm ? (
              <p className="m-0 py-[18px] text-center text-[13.5px] text-[var(--mu)]">
                No referees saved yet.
              </p>
            ) : (
              <div className="flex flex-col divide-y divide-[var(--bd)]">
                {state.referees.map((ref) => (
                  <div key={ref.id} className="flex items-start justify-between gap-[10px] py-[12px] first:pt-0 last:pb-0">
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
                        onError={() => onNotify('Copy blocked. Select text manually.')}
                      />
                      <button
                        type="button"
                        aria-label={`Edit ${ref.name}`}
                        onClick={() => {
                          setEditingRefId(ref.id);
                          setRefName(ref.name);
                          setRefRole(ref.role);
                          setRefEmail(ref.email);
                          setRefRelation(ref.relation);
                          setShowRefForm(true);
                        }}
                        className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[7px] border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]"
                      >
                        <Pencil className="h-[14px] w-[14px]" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${ref.name}`}
                        onClick={() => onDeleteReferee(ref.id)}
                        className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[7px] border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--rd)]"
                      >
                        <Trash2 className="h-[14px] w-[14px]" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Awards */}
        {activePage === 'awards' && (
          <div className="vigil-card rounded-[22px] p-[18px] sm:p-[22px]">
            <div className="mb-[14px] flex items-center justify-between gap-[10px]">
              <span className="tabular-nums text-[13px] font-medium text-[var(--mu)]">
                {state.awards.length} saved
              </span>
              {!showAwardForm && (
                <button
                  type="button"
                  onClick={() => {
                    resetAwardForm();
                    setShowAwardForm(true);
                  }}
                  className="vigil-press inline-flex min-h-[36px] cursor-pointer items-center gap-[5px] rounded-[9px] border border-[var(--bd)] bg-[var(--s)] px-[12px] text-[13px] font-semibold text-[var(--tx)] hover:border-[var(--bd-strong)]"
                >
                  <Plus className="h-[14px] w-[14px]" />
                  New
                </button>
              )}
            </div>

            {showAwardForm && (
              <div className="anim-panel-in mb-[14px] flex flex-col gap-[10px] rounded-[12px] border border-[var(--bd)] bg-[var(--bg)] p-[14px]">
                <ClearableInput value={awardTitle} onChange={setAwardTitle} placeholder="Award title" />
                <div className="grid grid-cols-1 gap-[10px] sm:grid-cols-[1fr_110px]">
                  <ClearableInput value={awardIssuer} onChange={setAwardIssuer} placeholder="Issuer" />
                  <ClearableInput value={awardYear} onChange={setAwardYear} placeholder="Year" />
                </div>
                <ClearableInput value={awardNote} onChange={setAwardNote} placeholder="Note (optional)" />
                <div className="flex justify-end gap-[8px]">
                  <button
                    type="button"
                    onClick={resetAwardForm}
                    className="vigil-press min-h-[38px] cursor-pointer rounded-[9px] border border-[var(--bd)] bg-[var(--s)] px-[14px] text-[13px] font-semibold text-[var(--tx)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAward}
                    className="vigil-press min-h-[38px] cursor-pointer rounded-[9px] border-0 bg-[var(--pr)] px-[15px] text-[13px] font-semibold text-[var(--pt)]"
                  >
                    {editingAwardId ? 'Update' : 'Save'}
                  </button>
                </div>
              </div>
            )}

            {state.awards.length === 0 && !showAwardForm ? (
              <p className="m-0 py-[18px] text-center text-[13.5px] text-[var(--mu)]">
                No awards saved yet.
              </p>
            ) : (
              <div className="flex flex-col divide-y divide-[var(--bd)]">
                {state.awards.map((award) => (
                  <div key={award.id} className="flex items-start justify-between gap-[10px] py-[12px] first:pt-0 last:pb-0">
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
                        onClick={() => {
                          setEditingAwardId(award.id);
                          setAwardTitle(award.title);
                          setAwardIssuer(award.issuer);
                          setAwardYear(award.year);
                          setAwardNote(award.note);
                          setShowAwardForm(true);
                        }}
                        className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[7px] border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]"
                      >
                        <Pencil className="h-[14px] w-[14px]" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${award.title}`}
                        onClick={() => onDeleteAward(award.id)}
                        className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[7px] border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--rd)]"
                      >
                        <Trash2 className="h-[14px] w-[14px]" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Files */}
        {activePage === 'files' && (
          <div className="vigil-card rounded-[22px] p-[18px] sm:p-[22px]">
            {state.docs.length > 0 && (
              <div className="mb-[16px] flex flex-col divide-y divide-[var(--bd)]">
                {state.docs.map((doc) => {
                  const sizeLabel =
                    typeof doc.sizeBytes === 'number' && doc.sizeBytes > 0
                      ? doc.sizeBytes >= 1024 * 1024
                        ? `${(doc.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
                        : `${Math.max(1, Math.round(doc.sizeBytes / 1024))} KB`
                      : '';
                  return (
                    <div key={doc.id} className="flex items-center justify-between gap-[10px] py-[11px] first:pt-0">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-medium text-[var(--tx)]">{doc.n}</div>
                        <div className="mt-[2px] text-[12px] text-[var(--mu)]">
                          {doc.l}
                          {sizeLabel ? ` · ${sizeLabel}` : ''}
                          {' · '}
                          <span className={doc.serverId ? 'font-medium text-[var(--pr)]' : 'text-[var(--warn-tx)]'}>
                            {doc.serverId ? 'Auto-attach ready' : 'Re-upload'}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${doc.n}`}
                        onClick={() => onDeleteDocument(doc.id)}
                        className="flex h-[32px] w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-[7px] border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--rd)]"
                      >
                        <Trash2 className="h-[14px] w-[14px]" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className={`flex flex-col gap-[10px] ${state.docs.length > 0 ? 'border-t border-[var(--bd)] pt-[14px]' : ''}`}>
              <label className="block text-[12.5px] font-medium text-[var(--mu)]">
                Upload PDF, DOC, DOCX, TXT, or image (max 8 MB) — saved on this device and auto-synced before each run.
              </label>
              <ClearableInput
                value={docName}
                onChange={setDocName}
                placeholder="Label (e.g. General CV, School CV)"
              />
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
                onChange={(e) => handleFileChange(e.target.files)}
                className="vigil-input"
              />
            </div>
          </div>
        )}

        {/* Form auto-fill */}
        {activePage === 'autofill' && (
          <div className="flex flex-col gap-[14px]">
            <div className="vigil-card rounded-[22px] p-[18px] sm:p-[22px]">
              <div className="flex flex-col gap-[16px]">
                <div
                  onClick={() => onToggleAutoRun(!autoRunWhenReady)}
                  className="flex cursor-pointer items-center justify-between gap-[12px]"
                >
                  <span className="min-w-0">
                    <span className="block text-[14px] font-semibold text-[var(--tx)]">
                      Auto-fill when ready
                    </span>
                    <span className="mt-[2px] block text-[12.5px] leading-[1.4] text-[var(--mu)]">
                      Start filling forms as soon as required details are complete.
                    </span>
                  </span>
                  <ToggleSwitch
                    checked={autoRunWhenReady}
                    onChange={onToggleAutoRun}
                    ariaLabel="Auto-fill when ready"
                  />
                </div>

                <div className="border-t border-[var(--bd)] pt-[16px]">
                  <div
                    onClick={() => onToggleAutoApplyOnDiscover(!autoApplyOnDiscover)}
                    className="flex cursor-pointer items-center justify-between gap-[12px]"
                  >
                    <span className="min-w-0">
                      <span className="block text-[14px] font-semibold text-[var(--tx)]">
                        Auto-apply on new matches
                      </span>
                      <span className="mt-[2px] block text-[12.5px] leading-[1.4] text-[var(--mu)]">
                        Starts qualifying matches found automatically. Stops on logins or CAPTCHAs.
                      </span>
                    </span>
                    <ToggleSwitch
                      checked={autoApplyOnDiscover}
                      onChange={onToggleAutoApplyOnDiscover}
                      ariaLabel="Auto-apply on new matches"
                    />
                  </div>

                  {autoApplyOnDiscover && (
                    <div className="mt-[12px] flex flex-col gap-[12px]">
                      <div className="grid grid-cols-2 gap-[4px] rounded-full border border-[var(--bd)] bg-[var(--s2)]/80 p-[4px]">
                        {(
                          [
                            ['fill_and_review', 'Fill & pause'],
                            ['submit_approved', 'Auto-submit'],
                          ] as const
                        ).map(([modeKey, label]) => (
                          <button
                            key={modeKey}
                            type="button"
                            onClick={() => onSetAutoApplyMode(modeKey)}
                            className={`h-[34px] cursor-pointer rounded-full border-0 px-[10px] text-[12.5px] whitespace-nowrap transition-colors ${
                              autoApplyMode === modeKey
                                ? 'bg-[var(--s)] font-semibold text-[var(--tx)] shadow-xs'
                                : 'bg-transparent font-medium text-[var(--mu)] hover:text-[var(--tx)]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center justify-between gap-[12px]">
                        <span className="text-[12.5px] font-medium text-[var(--mu)]">
                          Max applications per search
                        </span>
                        <div className="inline-flex items-center gap-[5px]">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              aria-pressed={autoApplyMaxPerRun === n}
                              onClick={() => onSetAutoApplyMaxPerRun(n)}
                              className={`h-[32px] w-[32px] cursor-pointer rounded-full border text-[12.5px] font-semibold transition-colors ${
                                autoApplyMaxPerRun === n
                                  ? 'border-[var(--pr)]/40 bg-[var(--pl)] text-[var(--pr)]'
                                  : 'border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] hover:border-[var(--pr)]/50'
                              }`}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {visibleJobs.length > 0 && (
              <RunTimelineInspector
                jobs={visibleJobs}
                initialJobId={inspectedJobId}
              />
            )}

            <div className="vigil-card rounded-[22px] p-[18px] sm:p-[22px]">
              <div className="mb-[12px] flex items-baseline justify-between gap-[8px]">
                <h2 className="font-display text-[15.5px] font-semibold text-[var(--tx)]">
                  Recent runs
                </h2>
                <span className="tabular-nums text-[12.5px] text-[var(--mu)]">
                  {activeJobCount} active
                </span>
              </div>

              {visibleJobs.length === 0 ? (
                <p className="m-0 py-[14px] text-center text-[13.5px] text-[var(--mu)]">
                  No runs yet.
                </p>
              ) : (
                <div className="flex flex-col divide-y divide-[var(--bd)]">
                  {visibleJobs.slice(0, 10).map((job) => {
                    const validationErrors = job.report?.validationErrors || [];
                    const skippedFields = job.report?.skippedFields || [];
                    const debugNotes = job.report?.debugNotes || [];
                    const hasDebug =
                      validationErrors.length > 0 ||
                      skippedFields.length > 0 ||
                      debugNotes.length > 0;
                    const debugOpen = Boolean(expandedJobDebug[job.id]);
                    const isRetryable =
                      job.status === 'error' || job.status === 'action_needed';
                    const metaBits: string[] = [];
                    if (job.report?.attempts && job.report.attempts > 0) {
                      metaBits.push(`${job.report.attempts} attempt${job.report.attempts === 1 ? '' : 's'}`);
                    }
                    if (job.report?.submitStrategy) {
                      metaBits.push(job.report.submitStrategy.replace(/_/g, ' '));
                    }
                    if (job.report?.fallbackUsed) {
                      metaBits.push(`fallback: ${job.report.fallbackUsed.replace(/_/g, ' ')}`);
                    }
                    return (
                      <div key={job.id} className="py-[12px] first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-[10px]">
                          <button
                            type="button"
                            onClick={() => onOpenOpportunity(job.opportunityId)}
                            className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left"
                          >
                            <div className="truncate text-[14px] font-semibold text-[var(--tx)] hover:text-[var(--pr)]">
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
                                    ? 'font-medium text-[var(--pr)]'
                                    : job.status === 'action_needed' || job.status === 'error'
                                      ? 'font-medium text-[var(--warn-tx)]'
                                      : ''
                                }
                              >
                                {JOB_STATUS_LABELS[job.status]}
                              </span>
                            </div>
                            {metaBits.length > 0 && (
                              <div className="tabular-nums mt-[2px] text-[11.5px] text-[var(--mu)]">
                                {metaBits.join(' · ')}
                              </div>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={job.status === 'running'}
                            onClick={() =>
                              void (isRetryable
                                ? onRetryJob(job.id, job.mode)
                                : onDispatchJob(job.id))
                            }
                            className="vigil-press inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-[5px] rounded-full border border-[var(--bd)] bg-[var(--s)] px-[12px] text-[12.5px] font-semibold text-[var(--tx)] hover:border-[var(--bd-strong)] disabled:opacity-50"
                          >
                            {isRetryable ? (
                              <RotateCcw className="h-[11px] w-[11px]" />
                            ) : (
                              <Play className="h-[11px] w-[11px]" />
                            )}
                            {isRetryable
                              ? 'Retry'
                              : automation?.githubDispatchConfigured || automation?.localRunnerAvailable
                                ? 'Run'
                                : 'Queue'}
                          </button>
                        </div>
                        {job.status === 'running' && job.progress?.detail ? (
                          <p className="m-0 mt-[5px] text-[13px] text-[var(--tx)] [overflow-wrap:anywhere]">
                            {job.progress.detail}
                          </p>
                        ) : job.report?.summary ? (
                          <p className="m-0 mt-[5px] text-[13px] text-[var(--mu)] [overflow-wrap:anywhere]">
                            {job.report.summary}
                          </p>
                        ) : null}
                        {validationErrors.length > 0 && (
                          <p className="m-0 mt-[5px] text-[12px] text-[var(--warn-tx)] [overflow-wrap:anywhere]">
                            Validation: {validationErrors.slice(0, 2).join('; ')}
                          </p>
                        )}
                        <div className="mt-[6px] flex flex-wrap items-center gap-[12px]">
                          {(() => {
                            const runLink = job.report?.artifactRunUrl || job.actionsUrl;
                            if (!runLink || !isSafeHttpsUrl(runLink)) return null;
                            return (
                              <a
                                href={runLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[12.5px] font-medium text-[var(--pr)] no-underline hover:underline"
                              >
                                {job.status === 'ready_for_review' || job.status === 'action_needed'
                                  ? 'Screenshot'
                                  : 'Actions logs'}
                              </a>
                            );
                          })()}
                          {(job.status === 'action_needed' || job.status === 'error') &&
                            isSafeHttpsUrl(job.url) && (
                              <a
                                href={job.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[12.5px] font-medium text-[var(--tx)] no-underline hover:underline"
                              >
                                Open portal
                              </a>
                            )}
                          <button
                            type="button"
                            onClick={() => {
                              setInspectedJobId(job.id);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--pr)] hover:underline"
                          >
                            Inspect
                          </button>
                          {hasDebug && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedJobDebug((prev) => ({
                                  ...prev,
                                  [job.id]: !debugOpen,
                                }))
                              }
                              className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--mu)] hover:text-[var(--tx)]"
                            >
                              {debugOpen ? 'Hide debug' : 'Debug'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void onCancelJob(job.id)}
                            className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--mu)] hover:text-[var(--rd)]"
                          >
                            Cancel
                          </button>
                        </div>
                        {debugOpen && hasDebug && (
                          <div className="mt-[8px] flex flex-col gap-[6px] rounded-[12px] border border-[var(--bd)] bg-[var(--bg)] p-[10px] text-[12px] leading-[1.45]">
                            {validationErrors.length > 0 && (
                              <div className="text-[var(--warn-tx)] [overflow-wrap:anywhere]">
                                <b className="font-semibold">Validation errors:</b>{' '}
                                {validationErrors.join(' · ')}
                              </div>
                            )}
                            {skippedFields.length > 0 && (
                              <div className="text-[var(--tx)] [overflow-wrap:anywhere]">
                                <b className="font-semibold">Skipped fields:</b>{' '}
                                {skippedFields.join(' · ')}
                              </div>
                            )}
                            {debugNotes.length > 0 && (
                              <div className="text-[var(--mu)] [overflow-wrap:anywhere]">
                                <b className="font-semibold text-[var(--tx)]">Notes:</b>{' '}
                                {debugNotes.join(' · ')}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="mt-[14px] border-t border-[var(--bd)] pt-[12px] text-[12.5px] text-[var(--mu)]">
                Runner:{' '}
                <span className="font-medium text-[var(--tx)]">
                  {automation?.runnerMode === 'built_in' ||
                  (!automation?.runnerMode && automation?.localRunnerAvailable)
                    ? 'Built-in browser ready'
                    : automation?.githubDispatchConfigured
                      ? 'Cloud runner connected'
                      : automation?.automationSecretConfigured
                        ? 'Scheduled only'
                        : 'Setup needed'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Search sources */}
        {activePage === 'sources' && (
          <div className="vigil-card rounded-[22px] p-[18px] sm:p-[22px]">
            <div className="mb-[14px] flex items-center justify-between gap-[10px]">
              <span className="tabular-nums text-[13px] font-medium text-[var(--mu)]">
                {activeSourcesCount} of {state.sources.length} enabled
              </span>
              <div className="flex items-center gap-[8px]">
                {busy ? (
                  <button
                    type="button"
                    onClick={onCancelScan}
                    className="vigil-press min-h-[36px] cursor-pointer rounded-[9px] border border-[var(--bd)] bg-[var(--s2)] px-[12px] text-[13px] font-semibold text-[var(--tx)] hover:text-[var(--rd)]"
                  >
                    Cancel
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onRunScan}
                    className="vigil-press inline-flex min-h-[36px] cursor-pointer items-center gap-[5px] rounded-[9px] border border-[var(--bd)] bg-[var(--s)] px-[12px] text-[13px] font-semibold text-[var(--tx)] hover:border-[var(--bd-strong)]"
                  >
                    <RefreshCw className="h-[13px] w-[13px]" />
                    Run now
                  </button>
                )}
                {!showSourceForm && (
                  <button
                    type="button"
                    onClick={() => setShowSourceForm(true)}
                    className="vigil-press inline-flex min-h-[36px] cursor-pointer items-center gap-[5px] rounded-[9px] border-0 bg-[var(--pr)] px-[12px] text-[13px] font-semibold text-[var(--pt)]"
                  >
                    <Plus className="h-[14px] w-[14px]" />
                    Add
                  </button>
                )}
              </div>
            </div>

            {showSourceForm && (
              <div className="anim-panel-in mb-[14px] flex flex-col gap-[10px] rounded-[12px] border border-[var(--bd)] bg-[var(--bg)] p-[14px]">
                <ClearableInput
                  value={sourceName}
                  onChange={setSourceName}
                  placeholder="Name (optional)"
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
                    className="vigil-press min-h-[38px] cursor-pointer rounded-[9px] border border-[var(--bd)] bg-[var(--s)] px-[14px] text-[13px] font-semibold text-[var(--tx)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveSource}
                    className="vigil-press min-h-[38px] cursor-pointer rounded-[9px] border-0 bg-[var(--pr)] px-[15px] text-[13px] font-semibold text-[var(--pt)]"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col divide-y divide-[var(--bd)]">
              {state.sources.map((src) => (
                <div key={src.id} className="flex min-h-[50px] items-center gap-[12px] py-[10px] first:pt-0 last:pb-0">
                  <input
                    type="checkbox"
                    checked={src.enabled}
                    onChange={() => onToggleSource(src.id)}
                    aria-label={`Toggle ${src.name}`}
                    className="h-[17px] w-[17px] shrink-0 cursor-pointer accent-[var(--pr)]"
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
                    aria-label={`Remove ${src.name}`}
                    onClick={() => onDeleteSource(src.id)}
                    className="flex h-[32px] w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-[7px] border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--rd)]"
                  >
                    <Trash2 className="h-[14px] w-[14px]" />
                  </button>
                </div>
              ))}
            </div>

            {runs.length > 0 && (
              <div className="mt-[14px] border-t border-[var(--bd)] pt-[12px]">
                <div className="mb-[6px] text-[12px] font-semibold text-[var(--mu)]">
                  History
                </div>
                <div className="flex flex-col divide-y divide-[var(--bd)]">
                  {runs.slice(0, 4).map((run) => (
                    <div key={run.id} className="flex items-center justify-between gap-[8px] py-[7px] text-[13px]">
                      <span className="text-[var(--tx)]">
                        {run.status === 'ok'
                          ? `${run.newCount} new · ${run.officialCount} official`
                          : 'Failed'}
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
              </div>
            )}
          </div>
        )}

        {/* Matching rules */}
        {activePage === 'matching' && (
          <div className="vigil-card rounded-[22px] p-[18px] sm:p-[22px]">
            <label className="mb-[8px] block text-[12.5px] font-medium text-[var(--mu)]">
              Opportunity types
            </label>
            <ChipGroup
              options={KINDS}
              selected={state.kinds}
              multi
              onToggle={(v) => onToggleMulti('kinds', v)}
            />

            <label className="mt-[18px] mb-[8px] flex flex-wrap items-baseline justify-between gap-[6px] text-[12.5px] font-medium text-[var(--mu)]">
              <span>Fields & disciplines</span>
              <span className="text-[11.5px] font-normal">
                {(state.domains || []).length === 0
                  ? 'Auto-matched from your profile'
                  : `${state.domains?.length} selected`}
              </span>
            </label>
            <ChipGroup
              options={DOMAINS}
              selected={state.domains || []}
              multi
              onToggle={(v) => onToggleMulti('domains', v)}
            />

            <div className="mt-[18px] grid grid-cols-1 gap-[16px] sm:grid-cols-2">
              <div>
                <label className="mb-[8px] block text-[12.5px] font-medium text-[var(--mu)]">
                  Work mode
                </label>
                <div className="flex flex-wrap gap-[7px]">
                  {WORK_MODE_OPTIONS.map((opt) => {
                    const active = (state.workMode || 'any') === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onSetWorkMode(opt.key)}
                        className={`min-h-[36px] cursor-pointer rounded-[10px] border px-[11px] py-[6px] text-[13px] font-medium transition-colors ${
                          active
                            ? 'border-[var(--pr)] bg-[var(--pl)] font-semibold text-[var(--pr)]'
                            : 'border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] hover:border-[var(--pr)]/50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-[8px] block text-[12.5px] font-medium text-[var(--mu)]">
                  Funding / pay
                </label>
                <div className="flex flex-wrap gap-[7px]">
                  {FUNDING_OPTIONS.map((opt) => {
                    const active = (state.fundingPref || 'any') === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onSetFundingPref(opt.key)}
                        className={`min-h-[36px] cursor-pointer rounded-[10px] border px-[11px] py-[6px] text-[13px] font-medium transition-colors ${
                          active
                            ? 'border-[var(--pr)] bg-[var(--pl)] font-semibold text-[var(--pr)]'
                            : 'border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] hover:border-[var(--pr)]/50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <label className="mt-[18px] mb-[8px] block text-[12.5px] font-medium text-[var(--mu)]">
              Level
            </label>
            <ChipGroup options={LEVELS} selected={state.level} onToggle={onSetLevel} />

            <label className="mt-[18px] mb-[8px] block text-[12.5px] font-medium text-[var(--mu)]">
              Preferred locations
            </label>
            <ChipGroup
              options={DESTINATIONS}
              selected={state.dest}
              multi
              onToggle={(v) => onToggleMulti('dest', v)}
            />

            <label className="mt-[18px] mb-[6px] block text-[12.5px] font-medium text-[var(--mu)]">
              Keywords
            </label>
            <ClearableInput
              multiline
              minHeight={82}
              value={state.q}
              onChange={onUpdateQuery}
              placeholder="e.g. fully funded, software engineering, remote"
            />

            <label className="mt-[16px] mb-[6px] block text-[12.5px] font-medium text-[var(--mu)]">
              Exclude keywords
            </label>
            <ClearableInput
              value={state.excludeKeywords || ''}
              onChange={onUpdateExcludeKeywords}
              placeholder="e.g. law, paralegal, nursing, sales, unpaid"
            />

            <div className="mt-[18px] grid grid-cols-1 gap-[14px] border-t border-[var(--bd)] pt-[16px] sm:grid-cols-2">
              <label className="flex cursor-pointer items-center justify-between gap-[10px]">
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold text-[var(--tx)]">
                    Strict profile match
                  </span>
                  <span className="block text-[12px] leading-[1.35] text-[var(--mu)]">
                    Filters out off-domain, senior, and wrong-level listings
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={state.strictMatch !== false}
                  onChange={(e) => onToggleStrictMatch(e.target.checked)}
                  className="h-[17px] w-[17px] shrink-0 cursor-pointer accent-[var(--pr)]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-[10px]">
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold text-[var(--tx)]">
                    Official portals only
                  </span>
                  <span className="block text-[12px] leading-[1.35] text-[var(--mu)]">
                    Skips blog roundups and aggregator feeds
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(state.officialOnly)}
                  onChange={(e) => onToggleOfficialOnly(e.target.checked)}
                  className="h-[17px] w-[17px] shrink-0 cursor-pointer accent-[var(--pr)]"
                />
              </label>
            </div>

            <div className="mt-[18px] grid grid-cols-1 gap-[16px] sm:grid-cols-2">
              <div>
                <label className="mb-[6px] flex items-center justify-between text-[12.5px] font-medium text-[var(--mu)]">
                  <span>Minimum fit</span>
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
                  className="mt-[8px] w-full cursor-pointer accent-[var(--pr)]"
                />
              </div>

              <div>
                <label className="mb-[6px] block text-[12.5px] font-medium text-[var(--mu)]">
                  Daily goal
                </label>
                <Stepper value={state.cap} onChange={onSetCap} />
              </div>
            </div>

            {(() => {
              const taste = state.taste || {
                mutedProviders: [],
                mutedCategories: [],
                mutedKeywords: [],
                likedCategories: [],
                likedProviders: [],
                recentFeedback: [],
              };
              const hasTaste =
                taste.mutedProviders.length > 0 ||
                taste.mutedCategories.length > 0 ||
                taste.mutedKeywords.length > 0 ||
                taste.likedProviders.length > 0 ||
                taste.likedCategories.length > 0;
              const removeChip = (
                key:
                  | 'mutedProviders'
                  | 'mutedCategories'
                  | 'mutedKeywords'
                  | 'likedProviders'
                  | 'likedCategories',
                val: string
              ) => {
                onUpdateTaste?.({
                  ...taste,
                  [key]: taste[key].filter((item) => item !== val),
                });
              };
              return (
                <div className="mt-[20px] border-t border-[var(--bd)] pt-[16px]">
                  <div className="mb-[8px] flex items-center justify-between gap-[8px]">
                    <span className="text-[12.5px] font-semibold text-[var(--tx)]">
                      Learned taste
                    </span>
                    {hasTaste && onUpdateTaste && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateTaste({
                            mutedProviders: [],
                            mutedCategories: [],
                            mutedKeywords: [],
                            likedCategories: [],
                            likedProviders: [],
                            recentFeedback: [],
                          })
                        }
                        className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-semibold text-[var(--mu)] hover:text-[var(--rd)]"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  {!hasTaste ? (
                    <p className="m-0 text-[12.5px] leading-[1.45] text-[var(--mu)]">
                      Vigil learns as you swipe: tap Prepare to boost similar matches, or Skip → Hide similar to mute noisy providers and keywords.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-[10px]">
                      {(taste.mutedProviders.length > 0 ||
                        taste.mutedCategories.length > 0 ||
                        taste.mutedKeywords.length > 0) && (
                        <div>
                          <div className="mb-[5px] text-[11.5px] text-[var(--mu)]">
                            Hidden from future searches
                          </div>
                          <div className="flex flex-wrap gap-[6px]">
                            {taste.mutedProviders.map((v) => (
                              <button
                                key={`mp-${v}`}
                                type="button"
                                onClick={() => removeChip('mutedProviders', v)}
                                className="vigil-press inline-flex cursor-pointer items-center gap-[5px] rounded-full border border-[var(--rd)]/30 bg-[var(--bg)] px-[10px] py-[4px] text-[12px] font-medium text-[var(--tx)] hover:border-[var(--rd)]"
                              >
                                <span className="text-[var(--rd)]">Provider:</span>
                                <span>{v}</span>
                                <X className="h-[11px] w-[11px] text-[var(--mu)]" />
                              </button>
                            ))}
                            {taste.mutedCategories.map((v) => (
                              <button
                                key={`mc-${v}`}
                                type="button"
                                onClick={() => removeChip('mutedCategories', v)}
                                className="vigil-press inline-flex cursor-pointer items-center gap-[5px] rounded-full border border-[var(--rd)]/30 bg-[var(--bg)] px-[10px] py-[4px] text-[12px] font-medium text-[var(--tx)] hover:border-[var(--rd)]"
                              >
                                <span className="text-[var(--rd)]">Type:</span>
                                <span>{v}</span>
                                <X className="h-[11px] w-[11px] text-[var(--mu)]" />
                              </button>
                            ))}
                            {taste.mutedKeywords.map((v) => (
                              <button
                                key={`mk-${v}`}
                                type="button"
                                onClick={() => removeChip('mutedKeywords', v)}
                                className="vigil-press inline-flex cursor-pointer items-center gap-[5px] rounded-full border border-[var(--rd)]/30 bg-[var(--bg)] px-[10px] py-[4px] text-[12px] font-medium text-[var(--tx)] hover:border-[var(--rd)]"
                              >
                                <span>“{v}”</span>
                                <X className="h-[11px] w-[11px] text-[var(--mu)]" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {(taste.likedProviders.length > 0 || taste.likedCategories.length > 0) && (
                        <div>
                          <div className="mb-[5px] text-[11.5px] text-[var(--mu)]">
                            Boosted from your activity
                          </div>
                          <div className="flex flex-wrap gap-[6px]">
                            {taste.likedProviders.map((v) => (
                              <button
                                key={`lp-${v}`}
                                type="button"
                                onClick={() => removeChip('likedProviders', v)}
                                className="vigil-press inline-flex cursor-pointer items-center gap-[5px] rounded-full border border-[var(--pr)]/35 bg-[var(--pl)]/55 px-[10px] py-[4px] text-[12px] font-medium text-[var(--pr)]"
                              >
                                <span>{v}</span>
                                <X className="h-[11px] w-[11px]" />
                              </button>
                            ))}
                            {taste.likedCategories.map((v) => (
                              <button
                                key={`lc-${v}`}
                                type="button"
                                onClick={() => removeChip('likedCategories', v)}
                                className="vigil-press inline-flex cursor-pointer items-center gap-[5px] rounded-full border border-[var(--pr)]/35 bg-[var(--pl)]/55 px-[10px] py-[4px] text-[12px] font-medium text-[var(--pr)]"
                              >
                                <span>{v}</span>
                                <X className="h-[11px] w-[11px]" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {/* Schedule & App */}
        {activePage === 'preferences' && (
          <div className="flex flex-col gap-[14px]">
            <div className="vigil-card rounded-[22px] p-[18px] sm:p-[22px]">
              <div
                onClick={() => onToggleAutoSearch(!autoSearch)}
                className="mb-[16px] flex cursor-pointer items-center justify-between gap-[12px] border-b border-[var(--bd)] pb-[14px]"
              >
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold text-[var(--tx)]">
                    Auto-search
                  </span>
                  <span className="block text-[12px] text-[var(--mu)]">
                    Run searches automatically without asking each time
                  </span>
                </span>
                <ToggleSwitch
                  checked={autoSearch}
                  onChange={onToggleAutoSearch}
                  ariaLabel="Auto-search"
                />
              </div>

              <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
                <div>
                  <label className="mb-[5px] block text-[12.5px] font-medium text-[var(--mu)]">
                    Search schedule
                  </label>
                  <CustomSelect
                    value={state.cadence}
                    onChange={(val) => onSetCadence(val as SearchCadence)}
                    options={cadenceOptions}
                    ariaLabel="Automatic search schedule"
                  />
                </div>
                {state.cadence === 'hourly' ||
                state.cadence === 'every_3h' ||
                state.cadence === 'every_6h' ? (
                  <div className="flex flex-col justify-end">
                    <div className="flex min-h-[42px] items-center rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] px-[12px] text-[13px] text-[var(--mu)]">
                      {autoSearch
                        ? 'Runs automatically in the background.'
                        : 'Paused until Auto-search is turned on.'}
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="mb-[5px] block text-[12.5px] font-medium text-[var(--mu)]">
                      Check time
                    </label>
                    <input
                      type="time"
                      value={state.time}
                      onChange={(e) => onSetTime(e.target.value || '08:00')}
                      className="vigil-input"
                    />
                  </div>
                )}
              </div>

              <div className="mt-[16px] grid grid-cols-1 gap-[14px] sm:grid-cols-2">
                <div>
                  <label className="mb-[5px] block text-[12.5px] font-medium text-[var(--mu)]">
                    Appearance
                  </label>
                  <CustomSelect
                    value={state.theme}
                    onChange={(val) => onSetTheme(val as ThemeMode)}
                    options={APPEARANCE_SELECT_OPTIONS}
                    ariaLabel="Appearance theme"
                  />
                </div>
                <div>
                  <label className="mb-[5px] block text-[12.5px] font-medium text-[var(--mu)]">
                    Notifications
                  </label>
                  <button
                    type="button"
                    onClick={onToggleNotif}
                    className={`vigil-press min-h-[42px] w-full cursor-pointer rounded-[10px] border px-[12px] text-[13.5px] font-semibold ${
                      state.notif
                        ? 'border-[var(--pr)] bg-[var(--pl)] text-[var(--pr)]'
                        : 'border-[var(--bd)] bg-[var(--s)] text-[var(--tx)] hover:border-[var(--bd-strong)]'
                    }`}
                  >
                    {state.notif ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>
              <div className="mt-[16px] border-t border-[var(--bd)] pt-[14px]">
                <div className="mb-[8px] text-[12.5px] font-medium text-[var(--mu)]">
                  Alert channels
                </div>
                <div className="flex flex-col gap-[8px] text-[13px]">
                  <div className="flex items-center justify-between gap-[10px]">
                    <span className="text-[var(--tx)]">In-app notifications</span>
                    <span className="font-medium text-[var(--pr)]">Active</span>
                  </div>
                  <div className="flex items-center justify-between gap-[10px]">
                    <span className="text-[var(--tx)]">Browser push</span>
                    <div className="flex items-center gap-[8px]">
                      {notificationDelivery?.webPushConfigured && onSendTestPush && (
                        <button
                          type="button"
                          onClick={() => void onSendTestPush()}
                          className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-medium text-[var(--pr)] underline-offset-2 hover:underline"
                        >
                          Send test
                        </button>
                      )}
                      <span
                        className={
                          notificationDelivery?.webPushConfigured
                            ? 'font-medium text-[var(--pr)]'
                            : 'text-[var(--mu)]'
                        }
                      >
                        {notificationDelivery?.webPushConfigured
                          ? `Active${(notificationDelivery.webPushSubscriptions || 0) > 1 ? ` (${notificationDelivery.webPushSubscriptions})` : ''}`
                          : 'Off'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-[10px]">
                    <span className="text-[var(--tx)]">Email alerts (Brevo)</span>
                    <span
                      className={
                        notificationDelivery?.emailConfigured
                          ? 'font-medium text-[var(--pr)]'
                          : 'text-[var(--mu)]'
                      }
                    >
                      {notificationDelivery?.emailConfigured ? 'Connected' : 'Not set'}
                    </span>
                  </div>
                </div>
                {typeof navigator !== 'undefined' &&
                  /iphone|ipad|ipod/i.test(navigator.userAgent) &&
                  !(
                    window.matchMedia?.('(display-mode: standalone)').matches ||
                    (navigator as Navigator & { standalone?: boolean }).standalone
                  ) && (
                    <p className="m-0 mt-[10px] text-[12px] leading-[1.45] text-[var(--mu)]">
                      On iPhone or iPad, tap Share → Add to Home Screen in Safari to turn on native push alerts.
                    </p>
                  )}
              </div>
            </div>

            {/* Local JSON Backup & Restore */}
            <div className="vigil-card rounded-[22px] p-[18px] sm:p-[22px]">
              <h2 className="font-display mb-[4px] text-[15.5px] font-semibold text-[var(--tx)]">
                Backup & restore
              </h2>
              <p className="m-0 mb-[14px] text-[12.5px] leading-[1.45] text-[var(--mu)]">
                Your profile, essays, awards, and applications stay local. Export a JSON copy anytime to move devices or keep a backup.
              </p>
              <input
                ref={backupInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => void handleBackupFileChange(e.target.files)}
              />
              <div className="flex flex-wrap gap-[8px]">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="vigil-press inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-full border border-[var(--bd)] bg-[var(--s)] px-[16px] text-[13px] font-semibold text-[var(--tx)] hover:border-[var(--pr)]/45"
                >
                  <Download className="h-[14px] w-[14px] text-[var(--pr)]" />
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={() => backupInputRef.current?.click()}
                  className="vigil-press inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-full border border-[var(--bd)] bg-[var(--bg)] px-[16px] text-[13px] font-semibold text-[var(--tx)] hover:border-[var(--pr)]/45"
                >
                  <Upload className="h-[14px] w-[14px]" />
                  Restore JSON
                </button>
              </div>
              {pendingBackup && (
                <div className="anim-panel-in mt-[14px] rounded-[16px] border border-[var(--bd)] bg-[var(--bg)] p-[14px]">
                  <div className="text-[13.5px] font-semibold text-[var(--tx)]">
                    Restore backup for {pendingBackup.summary.name}?
                  </div>
                  <p className="tabular-nums m-0 mt-[4px] text-[12.5px] text-[var(--mu)]">
                    {pendingBackup.summary.items} opportunities · {pendingBackup.summary.essays} essays · {pendingBackup.summary.awards} awards · {pendingBackup.summary.referees} referees · {pendingBackup.summary.docs} files
                  </p>
                  <div className="mt-[12px] flex flex-wrap justify-end gap-[8px]">
                    <button
                      type="button"
                      onClick={() => setPendingBackup(null)}
                      className="vigil-press min-h-[34px] cursor-pointer rounded-full border border-[var(--bd)] bg-[var(--s)] px-[14px] text-[12.5px] font-medium text-[var(--tx)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmImportBackup('merge')}
                      className="vigil-press min-h-[34px] cursor-pointer rounded-full border border-[var(--pr)]/40 bg-[var(--pl)] px-[14px] text-[12.5px] font-semibold text-[var(--pr)]"
                    >
                      Merge
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmImportBackup('replace')}
                      className="vigil-press min-h-[34px] cursor-pointer rounded-full border-0 bg-[var(--pr)] px-[14px] text-[12.5px] font-semibold text-[var(--pt)]"
                    >
                      Replace all
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="vigil-card rounded-[22px] p-[18px] sm:p-[22px]">
              {confirmReset ? (
                <div className="flex items-center justify-between gap-[10px]">
                  <span className="text-[13.5px] font-medium text-[var(--tx)]">
                    Erase all local data?
                  </span>
                  <div className="flex shrink-0 gap-[8px]">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="vigil-press min-h-[38px] cursor-pointer rounded-full border border-[var(--bd)] bg-[var(--s)] px-[14px] text-[13px] font-semibold text-[var(--tx)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={onResetAll}
                      className="vigil-press min-h-[38px] cursor-pointer rounded-full border-0 bg-[var(--rd)] px-[14px] text-[13px] font-semibold text-white"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="vigil-press min-h-[40px] w-full cursor-pointer rounded-full border border-[var(--bd)] bg-transparent text-[13.5px] font-medium text-[var(--mu)] hover:border-[var(--rd)]/40 hover:text-[var(--rd)]"
                >
                  Reset local data
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Main Profile Directory (compact, scannable, Fortune-500 settings aesthetic)
  return (
    <div className="mx-auto max-w-[700px]">
      <h1 className="font-display mb-[16px] text-[28px] font-bold tracking-[-0.025em] text-[var(--tx)] sm:text-[30px]">
        Profile
      </h1>

      {/* Compact Identity Card */}
      <div className="vigil-card mb-[22px] rounded-[22px] p-[18px]">
        <div className="flex items-center gap-[14px]">
          <div
            aria-hidden="true"
            className="font-display flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-full border border-[var(--pr)]/20 bg-[var(--pl)] text-[17px] font-bold text-[var(--pr)]"
          >
            {initialsFromName(state.p.name)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-display truncate text-[18px] font-bold text-[var(--tx)]">
              {state.p.name?.trim() || 'Your profile'}
            </div>
            <div className="truncate text-[13px] text-[var(--mu)]">
              {profileSubtitle}
            </div>
          </div>
          <span className="font-display tabular-nums shrink-0 text-[16px] font-semibold text-[var(--pr)]">
            {completion}%
          </span>
        </div>
        <div className="mt-[12px] h-[5px] overflow-hidden rounded-full bg-[var(--s2)]">
          <div
            className="anim-bar-fill h-full rounded-full bg-[var(--pr)]"
            style={{ width: `${completion}%` }}
          />
        </div>
        <input
          ref={cvInputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,application/pdf,image/*"
          className="hidden"
          onChange={(e) => void handleCvFileChange(e.target.files)}
        />
        <div className="mt-[14px] flex flex-wrap items-center justify-between gap-[10px] border-t border-[var(--bd)] pt-[12px]">
          <span className="min-w-[160px] flex-1 text-[12.5px] text-[var(--mu)]">
            Fill from a CV/transcript or tighten your profile text
          </span>
          <div className="flex flex-wrap items-center gap-[8px]">
            <button
              type="button"
              disabled={cvBusy}
              onClick={() => cvInputRef.current?.click()}
              className="vigil-press inline-flex h-[34px] shrink-0 cursor-pointer items-center gap-[5px] rounded-full border border-[var(--bd)] bg-[var(--bg)] px-[12px] text-[12.5px] font-medium text-[var(--tx)] transition-colors hover:border-[var(--pr)]/45 disabled:opacity-55"
            >
              <Upload className="h-[12px] w-[12px] text-[var(--pr)]" />
              {cvBusy ? 'Reading…' : 'Import CV'}
            </button>
            <button
              type="button"
              disabled={profileRewriteBusy}
              onClick={() => void handleRewriteWholeProfile()}
              className="vigil-press inline-flex h-[34px] shrink-0 cursor-pointer items-center gap-[5px] rounded-full border border-[var(--bd)] bg-[var(--s)] px-[12px] text-[12.5px] font-medium text-[var(--tx)] transition-colors hover:border-[var(--bd-strong)] disabled:opacity-55"
            >
              <Sparkles className="h-[12px] w-[12px] text-[var(--pr)]" />
              {profileRewriteBusy ? 'Rewriting…' : 'Rewrite profile'}
            </button>
          </div>
        </div>
      </div>

      {/* Review panel for CV / transcript extraction */}
      {parsedCv && (
        <div className="anim-panel-in vigil-card mb-[22px] rounded-[22px] p-[18px]">
          <div className="mb-[6px] flex items-center justify-between gap-[10px]">
            <h2 className="font-display text-[15px] font-bold text-[var(--tx)]">
              Extracted from document
            </h2>
            <button
              type="button"
              onClick={() => setParsedCv(null)}
              className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--mu)] hover:text-[var(--tx)]"
            >
              Discard
            </button>
          </div>
          <p className="m-0 mb-[10px] text-[12.5px] leading-[1.45] text-[var(--mu)]">
            {parsedCv.summary}
          </p>
          <div className="flex flex-col divide-y divide-[var(--bd)]">
            {Object.entries(parsedCv.fields).map(([key, nextVal]) => {
              const checked = Boolean(parsedCv.selectedFields[key]);
              const currentVal = (state.p[key] || '').trim();
              return (
                <label key={key} className="flex cursor-pointer items-start gap-[10px] py-[10px]">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setParsedCv((prev) =>
                        prev
                          ? {
                              ...prev,
                              selectedFields: {
                                ...prev.selectedFields,
                                [key]: e.target.checked,
                              },
                            }
                          : prev
                      )
                    }
                    className="mt-[3px] h-[15px] w-[15px] accent-[var(--pr)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-medium text-[var(--mu)]">
                      {PROFILE_KEY_LABELS[key] || key}
                      {currentVal && (
                        <span className="ml-[6px] text-[11px] text-[var(--am)]">
                          · Will replace current
                        </span>
                      )}
                    </div>
                    {currentVal && (
                      <div className="mt-[2px] truncate text-[12px] text-[var(--mu)] line-through">
                        {currentVal}
                      </div>
                    )}
                    <div className="mt-[2px] whitespace-pre-wrap text-[13.5px] leading-[1.48] text-[var(--tx)] [overflow-wrap:anywhere]">
                      {nextVal}
                    </div>
                  </div>
                </label>
              );
            })}
            {parsedCv.awards.map((award, idx) => {
              const checked = Boolean(parsedCv.selectedAwards[idx]);
              return (
                <label key={`aw-${idx}`} className="flex cursor-pointer items-start gap-[10px] py-[10px]">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setParsedCv((prev) =>
                        prev
                          ? {
                              ...prev,
                              selectedAwards: {
                                ...prev.selectedAwards,
                                [idx]: e.target.checked,
                              },
                            }
                          : prev
                      )
                    }
                    className="mt-[3px] h-[15px] w-[15px] accent-[var(--pr)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-medium text-[var(--mu)]">Award</div>
                    <div className="mt-[2px] text-[13.5px] font-medium text-[var(--tx)]">
                      {award.title}
                      {award.issuer ? ` · ${award.issuer}` : ''}
                      {award.year ? ` (${award.year})` : ''}
                    </div>
                    {award.note && (
                      <div className="mt-[2px] text-[12.5px] text-[var(--mu)]">{award.note}</div>
                    )}
                  </div>
                </label>
              );
            })}
          </div>
          <div className="mt-[14px] flex justify-end gap-[8px]">
            <button
              type="button"
              onClick={() => setParsedCv(null)}
              className="vigil-press h-[36px] cursor-pointer rounded-full border border-[var(--bd)] bg-[var(--s)] px-[14px] text-[13px] font-medium text-[var(--tx)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyParsedCv}
              className="vigil-press h-[36px] cursor-pointer rounded-full border-0 bg-[var(--pr)] px-[16px] text-[13px] font-semibold text-[var(--pt)]"
            >
              Apply selected
            </button>
          </div>
        </div>
      )}

      {/* Review panel for whole-profile rewrite (only visible after clicking Rewrite profile) */}
      {profileDraft && (
        <div className="anim-panel-in vigil-card mb-[22px] rounded-[22px] p-[18px]">
          <div className="mb-[12px] flex items-center justify-between gap-[10px]">
            <h2 className="font-display text-[15px] font-bold text-[var(--tx)]">
              Suggested rewrite
            </h2>
            <button
              type="button"
              onClick={() => setProfileDraft(null)}
              className="cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-medium text-[var(--mu)] hover:text-[var(--tx)]"
            >
              Discard
            </button>
          </div>
          <div className="flex flex-col divide-y divide-[var(--bd)]">
            {Object.entries(profileDraft.fields).map(([key, nextVal]) => {
              const checked = Boolean(profileDraft.selectedFields[key]);
              return (
                <label key={key} className="flex cursor-pointer items-start gap-[10px] py-[11px]">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setProfileDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              selectedFields: {
                                ...prev.selectedFields,
                                [key]: e.target.checked,
                              },
                            }
                          : prev
                      )
                    }
                    className="mt-[3px] h-[15px] w-[15px] accent-[var(--pr)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-medium text-[var(--mu)]">
                      {PROFILE_KEY_LABELS[key] || key}
                    </div>
                    <div className="mt-[3px] whitespace-pre-wrap text-[13.5px] leading-[1.52] text-[var(--tx)]">
                      {nextVal}
                    </div>
                  </div>
                </label>
              );
            })}
            {profileDraft.extra.map((item) => {
              const checked = Boolean(profileDraft.selectedExtra[item.id]);
              return (
                <label key={item.id} className="flex cursor-pointer items-start gap-[10px] py-[11px]">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setProfileDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              selectedExtra: {
                                ...prev.selectedExtra,
                                [item.id]: e.target.checked,
                              },
                            }
                          : prev
                      )
                    }
                    className="mt-[3px] h-[15px] w-[15px] accent-[var(--pr)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-medium text-[var(--mu)]">{item.l}</div>
                    <div className="mt-[3px] whitespace-pre-wrap text-[13.5px] leading-[1.52] text-[var(--tx)]">
                      {item.v}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
          <div className="mt-[14px] flex justify-end gap-[8px]">
            <button
              type="button"
              onClick={() => setProfileDraft(null)}
              className="vigil-press h-[36px] cursor-pointer rounded-[8px] border border-[var(--bd)] bg-[var(--s)] px-[14px] text-[13px] font-medium text-[var(--tx)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyProfileDraft}
              className="vigil-press h-[36px] cursor-pointer rounded-[8px] border-0 bg-[var(--pr)] px-[15px] text-[13px] font-semibold text-[var(--pt)]"
            >
              Apply changes
            </button>
          </div>
        </div>
      )}

      {/* Grouped Drill-Down Directory */}
      <div className="flex flex-col gap-[20px]">
        {directoryGroups.map((group) => (
          <section key={group.label}>
            <h2 className="mb-[7px] px-[2px] text-[12px] font-semibold tracking-[0.02em] text-[var(--mu)]">
              {group.label}
            </h2>
            <div className="vigil-card overflow-hidden rounded-[22px]">
              {group.rows.map(({ key, label, meta, Icon }, idx) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => openPage(key)}
                  className={`group flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-[12px] border-0 bg-transparent px-[16px] py-[12px] text-left transition-colors duration-150 hover:bg-[var(--s2)]/65 ${
                    idx < group.rows.length - 1 ? 'border-b border-[var(--bd)]' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-[12px]">
                    <Icon className="h-[16px] w-[16px] shrink-0 text-[var(--mu)] transition-colors group-hover:text-[var(--pr)]" strokeWidth={1.9} />
                    <span className="truncate text-[14.5px] font-medium text-[var(--tx)]">
                      {label}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-[8px]">
                    <span className="tabular-nums text-[13px] text-[var(--mu)]">
                      {meta}
                    </span>
                    <ChevronRight className="h-[15px] w-[15px] text-[var(--mu)] transition-transform duration-150 group-hover:translate-x-[2px] group-hover:text-[var(--pr)]" />
                  </div>
                </button>
              ))}
            </div>
          </section>
        ))}

        {/* Quick link to Notifications (Inbox) */}
        <section>
          <div className="vigil-card overflow-hidden rounded-[22px]">
            <button
              type="button"
              onClick={onOpenInbox}
              className="group flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-[12px] border-0 bg-transparent px-[16px] py-[12px] text-left transition-colors duration-150 hover:bg-[var(--s2)]/55"
            >
              <div className="flex min-w-0 items-center gap-[12px]">
                <Bell className="h-[16px] w-[16px] shrink-0 text-[var(--mu)] transition-colors group-hover:text-[var(--pr)]" strokeWidth={1.9} />
                <span className="truncate text-[14.5px] font-medium text-[var(--tx)]">
                  Notifications
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-[8px]">
                <span
                  className={`tabular-nums text-[13px] ${
                    unreadCount > 0 ? 'font-semibold text-[var(--pr)]' : 'text-[var(--mu)]'
                  }`}
                >
                  {unreadCount > 0 ? `${unreadCount} unread` : 'All read'}
                </span>
                <ChevronRight className="h-[15px] w-[15px] text-[var(--mu)] transition-transform duration-150 group-hover:translate-x-[2px] group-hover:text-[var(--pr)]" />
              </div>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
