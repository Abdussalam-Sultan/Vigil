import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomTabs } from './components/layout/BottomTabs';
import { TopBar } from './components/layout/TopBar';
import { AddUrlSheet } from './components/sheet/AddUrlSheet';
import { ApplicationSheet } from './components/sheet/ApplicationSheet';
import { QueueDrawer } from './components/sheet/QueueDrawer';
import { HideSimilarSheet, type MuteRuleType } from './components/sheets/HideSimilarSheet';
import { Toast } from './components/ui/Toast';
import { ApplicationsView } from './components/views/ApplicationsView';
import { InboxView } from './components/views/InboxView';
import { OnboardingView } from './components/views/OnboardingView';
import { ProfileView } from './components/views/ProfileView';
import { SearchView } from './components/views/SearchView';
import { TodayView } from './components/views/TodayView';
import {
  PROFILE_FIELDS,
  SCAN_MESSAGES,
  STORAGE_KEY,
} from './constants/vigil';
import {
  cancelScheduledRun,
  clearServerNotifications,
  completeScheduledRun,
  deleteServerDocument,
  fetchAutomationStatus,
  fetchDiscoveryStatus,
  fetchServerDocuments,
  fetchServerNotifications,
  generateApplicationPack,
  inspectOpportunityFormUrl,
  isWebPushSupported,
  markServerNotificationsRead,
  retryScheduledRun,
  scanOpportunities,
  scheduleAutomationRun,
  sendTestPushNotification,
  subscribeBrowserPush,
  syncDiscoveryConfig,
  triggerScheduledRunNow,
  unsubscribeBrowserPush,
  uploadDocumentFile,
} from './services/vigilService';
import { mergeVigilBackup } from './utils/backup';
import {
  deleteDocBlob,
  getDocBlob,
  saveDocBlob,
} from './utils/docVault';
import type {
  AutomationMode,
  AutomationStatusResponse,
  AwardRecord,
  DiscoveryRunLog,
  DiscoverySource,
  DocumentRecord,
  EssaySnippet,
  NotificationDeliveryStatus,
  OnboardingStep,
  Opportunity,
  RefereeRecord,
  SearchCadence,
  TabKey,
  ThemeMode,
  ToastState,
  VigilState,
  WritingTone,
} from './types/vigil';
import {
  applyTheme,
  countDoneToday,
  daysUntil,
  detectDocumentKey,
  isSafeHttpsUrl,
  isValidEmail,
  itemMatchesTasteMute,
  loadState,
  missingRequirements,
  normalizeTaste,
  saveState,
  todayKey,
  uid,
} from './utils/vigil';

export default function App() {
  const [state, setState] = useState<VigilState>(() => loadState());
  const [tab, setTab] = useState<TabKey>('today');
  const [busy, setBusy] = useState(false);
  const [scanMessage, setScanMessage] = useState<string>(SCAN_MESSAGES[0]);
  const [runs, setRuns] = useState<DiscoveryRunLog[]>([]);
  const [automation, setAutomation] = useState<AutomationStatusResponse | null>(null);
  const [notificationDelivery, setNotificationDelivery] =
    useState<NotificationDeliveryStatus | null>(null);
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [addUrlOpen, setAddUrlOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [hideSimilarItem, setHideSimilarItem] = useState<Opportunity | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const seenServerNotificationIdsRef = useRef<Set<string>>(new Set());
  const autoAppliedIdsRef = useRef<Set<string>>(new Set());
  const autoApplyScanIdsRef = useRef<Set<string>>(new Set());
  const autoScannedIdsRef = useRef<Set<string>>(new Set());
  const scanAbortRef = useRef<AbortController | null>(null);
  const generateAbortRefs = useRef<Map<string, AbortController>>(new Map());
  const stateRef = useRef(state);
  stateRef.current = state;

  const toastTimerRef = useRef<number | null>(null);
  const toastIdRef = useRef(0);

  // Sync theme to document root
  useEffect(() => {
    applyTheme(state.theme);
  }, [state.theme]);

  // Persist state to localStorage on changes
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Sync discovery schedule, categories, and sources to backend scheduler
  useEffect(() => {
    if (!state.done) return;
    const timer = window.setTimeout(() => {
      void syncDiscoveryConfig(stateRef.current).catch(() => {
        // Non-blocking sync
      });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [
    state.done,
    state.autoSearch,
    state.cadence,
    state.time,
    state.minMatch,
    state.autoApplyOnDiscover,
    state.autoApplyMode,
    state.autoApplyMaxPerRun,
    state.kinds,
    state.domains,
    state.level,
    state.dest,
    state.workMode,
    state.fundingPref,
    state.q,
    state.excludeKeywords,
    state.strictMatch,
    state.officialOnly,
    state.taste,
    state.sources,
    state.p.name,
    state.p.email,
    state.p.phone,
    state.p.country,
    state.p.city,
    state.p.address,
    state.p.nationality,
    state.p.dob,
    state.p.languages,
    state.p.school,
    state.p.course,
    state.p.gpa,
    state.p.gradYear,
    state.p.testScores,
    state.p.linkedin,
    state.p.github,
    state.p.portfolio,
    state.p.skills,
    state.p.interests,
    state.p.experience,
    state.p.careerGoals,
    state.p.financialNeed,
    state.p.availability,
    state.p.bio,
    state.extra,
    state.essays,
    state.referees,
    state.awards,
    state.writingTone,
    state.writingStyleNote,
  ]);

  // Load server discovery status, run history, and any opportunities found automatically in background
  const refreshDiscoveryStatus = useCallback(async (mergeBackground = false): Promise<Opportunity[]> => {
    try {
      const status = await fetchDiscoveryStatus();
      setRuns(status.runs || []);

      const recent = (status.recentDiscovered || []).map((x) => ({
        ...x,
        st: 'new' as const,
        ans: {},
      }));

      if (mergeBackground && recent.length > 0) {
        setState((prev) => {
          const seenUrls = new Set(prev.items.map((x) => (x.url || '').toLowerCase()));
          const seenTitles = new Set(prev.items.map((x) => (x.title || '').toLowerCase()));
          const fresh = recent.filter(
            (x) =>
              !seenUrls.has((x.url || '').toLowerCase()) &&
              !seenTitles.has((x.title || '').toLowerCase())
          );

          if (fresh.length === 0) return prev;
          return {
            ...prev,
            items: [...fresh, ...prev.items],
          };
        });
      }
      return recent;
    } catch {
      // Ignore transient status check errors on mount
      return [];
    }
  }, []);

  useEffect(() => {
    void refreshDiscoveryStatus(state.done);
  }, [state.done, refreshDiscoveryStatus]);

  // Sync document title unread badge
  const unreadCount = state.inbox.filter((n) => !n.r).length;
  useEffect(() => {
    document.title =
      unreadCount > 0 ? `(${unreadCount}) Vigil` : 'Vigil: scholarship agent';
  }, [unreadCount]);

  // Keep unread notifications visible inside Inbox so the Unread filter works cleanly.
  const handleMarkNotificationRead = useCallback((noteIndex: number) => {
    const target = stateRef.current.inbox[noteIndex];
    if (!target || target.r) return;
    setState((prev) => ({
      ...prev,
      inbox: prev.inbox.map((n, i) => (i === noteIndex ? { ...n, r: 1 } : n)),
    }));
    if (target.serverId) {
      void markServerNotificationsRead([target.serverId]).catch(() => {
        // Non-blocking sync
      });
    }
  }, []);

  const handleMarkAllNotificationsRead = useCallback(() => {
    const serverIdsToRead = stateRef.current.inbox
      .filter((n) => !n.r && n.serverId)
      .map((n) => n.serverId as string);
    setState((prev) => ({
      ...prev,
      inbox: prev.inbox.map((n) => (n.r ? n : { ...n, r: 1 })),
    }));
    if (serverIdsToRead.length > 0) {
      void markServerNotificationsRead(serverIdsToRead).catch(() => {
        // Non-blocking sync
      });
    }
  }, []);

  const showToast = useCallback(
    (
      message: string,
      actionLabel?: string,
      onAction?: () => void,
      secondaryActionLabel?: string,
      onSecondaryAction?: () => void
    ) => {
      toastIdRef.current += 1;
      setToast({
        id: toastIdRef.current,
        message,
        actionLabel,
        onAction,
        secondaryActionLabel,
        onSecondaryAction,
      });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(
        () => setToast(null),
        actionLabel || secondaryActionLabel ? 6000 : 4200
      );
    },
    []
  );

  const handleToastAction = useCallback(() => {
    if (toast?.onAction) toast.onAction();
    setToast(null);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
  }, [toast]);

  const handleToastSecondaryAction = useCallback(() => {
    if (toast?.onSecondaryAction) toast.onSecondaryAction();
    setToast(null);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
  }, [toast]);

  const openOpportunityById = useCallback(
    async (oppId?: string, fallbackTab: TabKey = 'today') => {
      let found = oppId
        ? stateRef.current.items.find((i) => i.id === oppId)
        : undefined;
      let syncedRecent: Opportunity[] = [];

      if (!found) {
        syncedRecent = await refreshDiscoveryStatus(true);
        if (oppId) {
          found = stateRef.current.items.find((i) => i.id === oppId);
          if (!found && syncedRecent.length > 0) {
            const matchById = syncedRecent.find((i) => i.id === oppId);
            if (matchById) {
              found =
                stateRef.current.items.find(
                  (i) =>
                    (i.url && matchById.url && i.url.toLowerCase() === matchById.url.toLowerCase()) ||
                    i.title.toLowerCase() === matchById.title.toLowerCase()
                ) || matchById;
            }
          }
        }
      }

      setQueueOpen(false);
      setAddUrlOpen(false);

      if (found) {
        if (found.st === 'new') {
          const targetId = found.id;
          const targetFallback = found;
          setState((prev) => {
            const existsIdx = prev.items.findIndex((i) => i.id === targetId);
            if (existsIdx === 0) return prev;
            if (existsIdx > 0) {
              const target = prev.items[existsIdx];
              const rest = prev.items.filter((i) => i.id !== targetId);
              return { ...prev, items: [target, ...rest] };
            }
            const seenUrls = new Set(prev.items.map((x) => (x.url || '').toLowerCase()));
            const seenTitles = new Set(prev.items.map((x) => (x.title || '').toLowerCase()));
            if (
              seenUrls.has((targetFallback.url || '').toLowerCase()) ||
              seenTitles.has((targetFallback.title || '').toLowerCase())
            ) {
              return prev;
            }
            return { ...prev, items: [targetFallback, ...prev.items] };
          });
          setSheetId(null);
          setTab('today');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          setSheetId(found.id);
          if (found.st === 'ready' || found.st === 'done' || found.st === 'need') {
            setTab('pipe');
          }
        }
        return;
      }

      const existingUrls = new Set(
        stateRef.current.items.map((x) => (x.url || '').toLowerCase()).filter(Boolean)
      );
      const existingTitles = new Set(
        stateRef.current.items.map((x) => (x.title || '').toLowerCase()).filter(Boolean)
      );
      const hasNewSynced = syncedRecent.some(
        (x) =>
          !existingUrls.has((x.url || '').toLowerCase()) &&
          !existingTitles.has((x.title || '').toLowerCase())
      );
      const hasWaiting =
        stateRef.current.items.some((i) => i.st === 'new') || hasNewSynced;
      setSheetId(null);
      if (hasWaiting || fallbackTab === 'today') {
        setTab(hasWaiting ? 'today' : 'search');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        showToast(
          hasWaiting
            ? 'Synced latest matches'
            : 'Synced latest search results — no waiting matches right now'
        );
      } else {
        setTab(fallbackTab);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [refreshDiscoveryStatus, showToast]
  );

  // Open exact application from ?open=<id>&tab=<tab> query params (cold Web Push open) or SW postMessage (already-open app)
  useEffect(() => {
    if (!state.done) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const openId = params.get('open');
      const rawTab = params.get('tab');
      const validTabs: TabKey[] = ['today', 'search', 'pipe', 'inbox', 'me'];
      const targetTab =
        rawTab && validTabs.includes(rawTab as TabKey)
          ? (rawTab as TabKey)
          : 'today';
      if (openId || rawTab) {
        params.delete('open');
        params.delete('tab');
        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
        void openOpportunityById(openId || undefined, targetTab);
      }
    } catch {
      // Ignore restricted history APIs
    }
  }, [state.done, openOpportunityById]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as
        | { type?: string; opportunityId?: string; tab?: string }
        | undefined;
      if (data?.type === 'VIGIL_OPEN_OPPORTUNITY') {
        const validTabs: TabKey[] = ['today', 'search', 'pipe', 'inbox', 'me'];
        const targetTab =
          data.tab && validTabs.includes(data.tab as TabKey)
            ? (data.tab as TabKey)
            : 'today';
        void openOpportunityById(data.opportunityId || undefined, targetTab);
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, [openOpportunityById]);

  const pushNotification = useCallback(
    (title: string, body: string, id?: string) => {
      const isSearchAlert = /new match|match(?:es)? found|search/i.test(title);
      const entry = {
        t: title,
        b: body,
        id,
        at: new Date().toLocaleString(),
        r: 0 as const,
      };
      setState((prev) => ({
        ...prev,
        inbox: [entry, ...prev.inbox].slice(0, 50),
      }));
      showToast(
        title,
        id || isSearchAlert ? 'Open' : undefined,
        id || isSearchAlert ? () => void openOpportunityById(id, 'today') : undefined
      );
      try {
        if (
          stateRef.current.notif &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          const browserNotif = new Notification(title, { body });
          if (id || isSearchAlert) {
            browserNotif.onclick = () => {
              window.focus();
              void openOpportunityById(id, 'today');
              browserNotif.close();
            };
          }
        }
      } catch {
        // Ignore restricted notification environments
      }
    },
    [openOpportunityById, showToast]
  );

  const refreshAutomationStatus = useCallback(
    async (_notifyNew = false) => {
      try {
        const data = await fetchAutomationStatus();
        setAutomation(data);

        // Merge discovered form fields and auto-mark verified browser submissions as done
        const jobs = data.jobs || [];
        const jobsWithFields = jobs.filter(
          (j) =>
            (j.mode === 'scan_fields' && Boolean(j.report)) ||
            (j.report?.discoveredFields && j.report.discoveredFields.length > 0) ||
            (j.report?.missingRequiredFields && j.report.missingRequiredFields.length > 0)
        );
        const submittedOppIds = new Set(
          jobs
            .filter((j) => j.status === 'completed' && j.report?.submitted === true)
            .map((j) => j.opportunityId)
        );
        if (jobsWithFields.length > 0 || submittedOppIds.size > 0) {
          setState((prev) => {
            let changed = false;
            const nextItems = prev.items.map((item) => {
              let next = item;
              if (submittedOppIds.has(item.id) && item.st !== 'done') {
                next = { ...next, st: 'done', dd: next.dd || todayKey() };
                changed = true;
              }
              const matchJob = jobsWithFields.find((j) => j.opportunityId === item.id);
              if (!matchJob?.report) return next;
              const incoming = [
                ...(matchJob.report.discoveredFields || []),
                ...(matchJob.report.missingRequiredFields || []),
              ];
              if (incoming.length === 0 && matchJob.mode !== 'scan_fields') return next;
              const byKey = new Map<string, (typeof item.req)[number]>();
              for (const existingField of next.req || []) {
                if (existingField?.k && existingField?.l) {
                  byKey.set(existingField.k, existingField);
                }
              }
              for (const f of incoming) {
                if (!f?.k || !f?.l) continue;
                const prevField = byKey.get(f.k);
                if (!prevField) {
                  byKey.set(f.k, f);
                } else if (
                  (typeof f.required === 'boolean' && prevField.required !== f.required) ||
                  ((!prevField.options || prevField.options.length === 0) && f.options?.length)
                ) {
                  byKey.set(f.k, {
                    ...prevField,
                    ...(typeof f.required === 'boolean' ? { required: f.required } : {}),
                    ...(f.options?.length ? { options: f.options } : {}),
                  });
                }
              }
              const merged = Array.from(byKey.values());
              const reqSignature = (r: (typeof item.req)[number]) =>
                `${r.k}:${r.t}:${r.required === false ? 0 : r.required === true ? 1 : 'u'}:${r.options?.length || 0}`;
              const prevSig = JSON.stringify((next.req || []).map(reqSignature));
              const nextSig = JSON.stringify(merged.map(reqSignature));
              const scanWasRun =
                matchJob.mode === 'scan_fields' ||
                typeof matchJob.report.formScanComplete === 'boolean';
              const scanComplete = matchJob.report.formScanComplete === true;
              const formScanStatus = scanComplete
                ? 'verified_html'
                : scanWasRun
                  ? 'needs_browser_scan'
                  : next.formScanStatus;
              if (
                prevSig === nextSig &&
                next.formScanStatus === formScanStatus &&
                next.formScanComplete === (scanWasRun ? scanComplete : next.formScanComplete)
              ) return next;
              const genuinelyMissing = missingRequirements(prev, { ...next, req: merged });
              changed = true;
              return {
                ...next,
                req: merged,
                ...(scanWasRun ? { formScanComplete: scanComplete } : {}),
                ...(formScanStatus ? { formScanStatus } : {}),
                formNotice: matchJob.report.summary ||
                  (genuinelyMissing.length > 0
                    ? `Playwright found ${merged.length} field${merged.length === 1 ? '' : 's'} — ${genuinelyMissing.length} still need your answer.`
                    : `Playwright found ${merged.length} form field${merged.length === 1 ? '' : 's'}.`),
              };
            });
            return changed ? { ...prev, items: nextItems } : prev;
          });
        }
      } catch {
        // Ignore transient status fetch issues
      }
    },
    []
  );

  const refreshServerNotifications = useCallback(
    async (notifyToasts = false) => {
      try {
        const data = await fetchServerNotifications();
        setNotificationDelivery(data.delivery);
        const incoming = data.notifications || [];
        if (incoming.length === 0) return;

        const freshEntries: Array<{
          serverId: string;
          level: 'info' | 'success' | 'action' | 'error';
          t: string;
          b: string;
          at: string;
          r: 0 | 1;
          id?: string;
        }> = [];
        for (const n of incoming) {
          if (seenServerNotificationIdsRef.current.has(n.id)) continue;
          seenServerNotificationIdsRef.current.add(n.id);
          freshEntries.push({
            serverId: n.id,
            level: n.level,
            t: n.title,
            b: n.body,
            id: n.opportunityId,
            at: new Date(n.createdAt).toLocaleString(),
            r: n.read ? 1 : 0,
          });
        }
        if (freshEntries.length === 0) return;

        setState((prev) => {
          const existingServerIds = new Set(
            prev.inbox.map((item) => item.serverId).filter(Boolean)
          );
          const unique = freshEntries.filter(
            (item) => !existingServerIds.has(item.serverId)
          );
          if (unique.length === 0) return prev;
          return {
            ...prev,
            inbox: [...unique, ...prev.inbox].slice(0, 60),
          };
        });

        const hasSearchAlert = freshEntries.some(
          (e) => e.level !== 'error' && /new match|match(?:es)? found|search/i.test(e.t)
        );
        if (hasSearchAlert) {
          void refreshDiscoveryStatus(true);
        }

        const latestUnread = freshEntries.find((e) => !e.r);
        if (notifyToasts && latestUnread) {
          const isSearchAlert =
            latestUnread.level !== 'error' &&
            /new match|match(?:es)? found|search/i.test(latestUnread.t);
          showToast(
            latestUnread.t,
            latestUnread.id || isSearchAlert ? 'Open' : undefined,
            latestUnread.id || isSearchAlert
              ? () => void openOpportunityById(latestUnread.id, 'today')
              : undefined
          );
          try {
            if (
              stateRef.current.notif &&
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted'
            ) {
              const browserNotif = new Notification(latestUnread.t, { body: latestUnread.b });
              if (latestUnread.id || isSearchAlert) {
                const targetId = latestUnread.id;
                browserNotif.onclick = () => {
                  window.focus();
                  void openOpportunityById(targetId, 'today');
                  browserNotif.close();
                };
              }
            }
          } catch {
            // Ignore restricted environments
          }
        }
      } catch {
        // Ignore transient errors
      }
    },
    [openOpportunityById, refreshDiscoveryStatus, showToast]
  );

  const syncDocsInFlightRef = useRef<Promise<VigilState> | null>(null);

  const syncMissingDocuments = useCallback(async (): Promise<VigilState> => {
    if (syncDocsInFlightRef.current) return syncDocsInFlightRef.current;

    const task = (async () => {
      const current = stateRef.current;
      if (current.docs.length === 0) return current;

      try {
        const liveDocs = await fetchServerDocuments();
        const liveIds = new Set(liveDocs.map((d) => d.id));
        const missingDocs = current.docs.filter(
          (doc) => !doc.serverId || !liveIds.has(doc.serverId)
        );
        if (missingDocs.length === 0) return current;

        const updates = new Map<string, Partial<DocumentRecord>>();
        await Promise.all(
          missingDocs.map(async (doc) => {
            try {
              const cached = await getDocBlob(doc.id);
              if (!cached) {
                if (doc.serverId) {
                  updates.set(doc.id, { serverId: undefined });
                }
                return;
              }
              const restored = await uploadDocumentFile(
                doc.k,
                doc.l,
                cached.blob,
                cached.filename || doc.n,
                cached.mimeType || doc.mimeType
              );
              updates.set(doc.id, {
                serverId: restored.id,
                mimeType: restored.mimeType,
                sizeBytes: restored.sizeBytes,
              });
            } catch {
              // Keep existing record as-is on transient network error
            }
          })
        );

        if (updates.size === 0) return current;
        const nextDocs = current.docs.map((d) =>
          updates.has(d.id) ? { ...d, ...updates.get(d.id)! } : d
        );
        setState((prev) => ({
          ...prev,
          docs: prev.docs.map((d) =>
            updates.has(d.id) ? { ...d, ...updates.get(d.id)! } : d
          ),
        }));
        return { ...current, docs: nextDocs };
      } catch {
        return current;
      } finally {
        syncDocsInFlightRef.current = null;
      }
    })();

    syncDocsInFlightRef.current = task;
    return task;
  }, []);

  useEffect(() => {
    void refreshAutomationStatus(false);
    void refreshServerNotifications(false);
    void syncMissingDocuments();
    if (
      stateRef.current.notif &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted' &&
      isWebPushSupported()
    ) {
      void subscribeBrowserPush()
        .then((delivery) => {
          if (delivery) setNotificationDelivery(delivery);
        })
        .catch(() => {
          // Non-blocking push re-sync
        });
    }
  }, [refreshAutomationStatus, refreshServerNotifications, syncMissingDocuments]);

  // Immediately catch up on background activity when the user re-opens or refocuses the app
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && stateRef.current.done) {
        void refreshDiscoveryStatus(true);
        void refreshAutomationStatus(true);
        void refreshServerNotifications(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [refreshAutomationStatus, refreshDiscoveryStatus, refreshServerNotifications]);

  // Poll faster (every 4s) while any Playwright job is actively running so live steps stream promptly
  const hasRunningJob = Boolean(
    automation?.jobs?.some((j) => j.status === 'running')
  );
  useEffect(() => {
    if (!hasRunningJob) return;
    const interval = window.setInterval(() => {
      void refreshAutomationStatus(true);
      void refreshServerNotifications(true);
    }, 4_000);
    return () => window.clearInterval(interval);
  }, [hasRunningJob, refreshAutomationStatus, refreshServerNotifications]);

  const handleScheduleJob = useCallback(
    async (item: Opportunity, scheduledForIso: string, mode: AutomationMode) => {
      try {
        const syncedState =
          mode === 'fill_and_review' ? await syncMissingDocuments() : stateRef.current;
        const job = await scheduleAutomationRun(
          item,
          syncedState,
          scheduledForIso,
          mode
        );
        await refreshAutomationStatus(false);
        const label = new Date(job.scheduledFor).toLocaleString([], {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        showToast(`Scheduled for ${label}`);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not schedule this run.'
        );
      }
    },
    [refreshAutomationStatus, showToast]
  );

  const handleCancelJob = useCallback(
    async (jobId: string) => {
      try {
        await cancelScheduledRun(jobId);
        await refreshAutomationStatus(false);
        showToast('Scheduled run cancelled');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not cancel scheduled run.'
        );
      }
    },
    [refreshAutomationStatus, showToast]
  );

  const handleDispatchJob = useCallback(
    async (jobId: string) => {
      try {
        const result = await triggerScheduledRunNow(jobId);
        await refreshAutomationStatus(false);
        showToast(
          result.dispatched
            ? 'Playwright run started'
            : result.reason || 'Queued for next check'
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not start scheduled run.'
        );
      }
    },
    [refreshAutomationStatus, showToast]
  );

  const handleRetryJob = useCallback(
    async (jobId: string, mode?: AutomationMode) => {
      try {
        const result = await retryScheduledRun(jobId, mode);
        await refreshAutomationStatus(false);
        showToast(
          result.dispatched
            ? 'Retrying run with fallback strategy'
            : result.reason || 'Retry queued for next check'
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not retry this run.'
        );
      }
    },
    [refreshAutomationStatus, showToast]
  );

  const handleRunAutomationNow = useCallback(
    async (
      item: Opportunity,
      autoTriggered = false,
      modeOverride: 'fill_and_review' | 'submit_approved' = 'fill_and_review'
    ) => {
      if (!isSafeHttpsUrl(item.url)) {
        if (!autoTriggered) {
          showToast('Add a valid portal URL first.');
        }
        return;
      }
      const isSubmit = modeOverride === 'submit_approved';
      try {
        const syncedState = await syncMissingDocuments();
        const job = await scheduleAutomationRun(
          item,
          syncedState,
          new Date().toISOString(),
          modeOverride
        );
        const dispatch = await triggerScheduledRunNow(job.id);
        await refreshAutomationStatus(false);
        if (dispatch.dispatched) {
          pushNotification(
            isSubmit
              ? 'Submitting your application in browser'
              : autoTriggered
                ? 'Playwright started filling your form'
                : 'Filling your form now',
            isSubmit
              ? `${item.title}: filling your reviewed answers, checking validation & CAPTCHAs, and clicking Submit with a confirmation screenshot.`
              : `${item.title}: opening the portal, filling matching fields, and pausing before Submit.`,
            item.id
          );
        } else {
          pushNotification(
            isSubmit
              ? 'Approved submit queued'
              : autoTriggered
                ? 'Draft ready — queued'
                : 'Queued for auto-fill',
            `${item.title}: will run as soon as the browser runner is ready.`,
            item.id
          );
        }
      } catch (err) {
        if (!autoTriggered) {
          showToast(
            err instanceof Error
              ? err.message
              : isSubmit
                ? 'Could not start browser submission.'
                : 'Could not start Playwright form fill.'
          );
        }
      }
    },
    [pushNotification, refreshAutomationStatus, showToast]
  );

  const handleApproveAndSubmit = useCallback(
    async (item: Opportunity) => {
      await handleRunAutomationNow(item, false, 'submit_approved');
    },
    [handleRunAutomationNow]
  );

  const handleInspectForm = useCallback(
    async (item: Opportunity, silent = false) => {
      if (!isSafeHttpsUrl(item.url)) {
        if (!silent) showToast('Add a valid official portal URL first.');
        return;
      }
      try {
        const result = await inspectOpportunityFormUrl(item.url);
        setState((prev) => ({
          ...prev,
          items: prev.items.map((x) => {
            if (x.id !== item.id) return x;
            return {
              ...x,
              req: result.fields.length > 0 ? result.fields : x.req,
              formScanStatus: result.formScanStatus,
              formScanComplete: result.formScanComplete,
              formNotice: result.notice,
              applyLinks: result.applyLinks,
            };
          }),
        }));
        if (!silent) {
          showToast(
            result.fields.length > 0
              ? `Found ${result.fields.length} form field${result.fields.length === 1 ? '' : 's'}`
              : result.formScanStatus === 'js_challenge'
                ? 'Try Scan in browser'
                : 'No HTML fields found'
          );
        } else if (result.fields.length > 0) {
          showToast(
            `Scanned ${result.fields.length} real field${result.fields.length === 1 ? '' : 's'} — review below`
          );
        }
      } catch (err) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : 'Could not inspect the form right now.'
          );
        }
      }
    },
    [showToast]
  );

  const maybeAutoScanItem = useCallback(
    (item?: Opportunity) => {
      if (!item || !isSafeHttpsUrl(item.url)) return;
      if (item.st === 'done' || item.st === 'skip') return;
      const needsScan = !item.formScanStatus || (item.req || []).length === 0;
      if (!needsScan) return;
      if (autoScannedIdsRef.current.has(item.id)) return;
      autoScannedIdsRef.current.add(item.id);
      void handleInspectForm(item, true);
    },
    [handleInspectForm]
  );

  // Automatically scan unscanned application forms when any application sheet opens (including notification deep-links)
  useEffect(() => {
    if (!sheetId) return;
    const active = stateRef.current.items.find((i) => i.id === sheetId);
    if (active) maybeAutoScanItem(active);
  }, [sheetId, maybeAutoScanItem]);

  const handleScanFieldsWithPlaywright = useCallback(
    async (
      item: Opportunity,
      answers: Record<string, string> = {},
      rawFiles: Record<string, File> = {}
    ) => {
      if (!isSafeHttpsUrl(item.url)) {
        showToast('Add a valid official portal URL first.');
        return;
      }
      try {
        const currentState = stateRef.current;
        const selectedDocIds: Record<string, string> = {};
        const docsToUpload = Object.entries(rawFiles).filter(([key, file]) => {
          const existing = currentState.docs.find(
            (doc) => doc.k === key && doc.n === file.name && doc.sizeBytes === file.size
          );
          if (existing) selectedDocIds[key] = existing.id;
          return !existing;
        });
        const uploadedDocs = await Promise.all(
          docsToUpload.map(async ([key, file]): Promise<DocumentRecord> => {
            const label = item.req.find((field) => field.k === key)?.l || key;
            const id = uid();
            const vaultPromise = saveDocBlob(id, file, file.name, file.type);
            try {
              const saved = await uploadDocumentFile(key, label, file);
              await vaultPromise;
              selectedDocIds[key] = id;
              return {
                id,
                k: saved.key || key,
                l: label,
                n: file.name,
                serverId: saved.id,
                mimeType: saved.mimeType,
                sizeBytes: saved.sizeBytes,
              };
            } catch (err) {
              await vaultPromise;
              throw err;
            }
          })
        );
        const scanItem: Opportunity = {
          ...item,
          ans: { ...(item.ans || {}), ...answers },
          docChoices: { ...(item.docChoices || {}), ...selectedDocIds },
        };
        const scanState: VigilState = {
          ...currentState,
          docs: [...currentState.docs, ...uploadedDocs],
        };
        if (uploadedDocs.length > 0 || Object.keys(answers).length > 0) {
          setState((prev) => ({
            ...prev,
            docs: [...prev.docs, ...uploadedDocs],
            items: prev.items.map((entry) =>
              entry.id === item.id
                ? {
                    ...entry,
                    ans: { ...(entry.ans || {}), ...answers },
                    docChoices: { ...(entry.docChoices || {}), ...selectedDocIds },
                  }
                : entry
            ),
          }));
        }
        const job = await scheduleAutomationRun(
          scanItem,
          scanState,
          new Date().toISOString(),
          'scan_fields'
        );
        const dispatch = await triggerScheduledRunNow(job.id);
        await refreshAutomationStatus(false);
        showToast(
          dispatch.dispatched
            ? 'Scanning live form…'
            : 'Form scan queued'
        );
      } catch (err) {
        autoApplyScanIdsRef.current.delete(item.id);
        showToast(
          err instanceof Error ? err.message : 'Could not start browser form scan.'
        );
      }
    },
    [refreshAutomationStatus, showToast]
  );

  const handleCancelScan = useCallback(() => {
    scanAbortRef.current?.abort();
    scanAbortRef.current = null;
    setBusy(false);
    setState((prev) => ({ ...prev, ob: prev.ob === -1 ? 0 : prev.ob }));
    showToast('Search cancelled');
  }, [showToast]);

  const handleCancelGenerate = useCallback(
    (targetId: string) => {
      const controller = generateAbortRefs.current.get(targetId);
      if (controller) {
        controller.abort();
        generateAbortRefs.current.delete(targetId);
      }
      setState((prev) => ({
        ...prev,
        items: prev.items.map((i) =>
          i.id === targetId && i.st === 'busy' ? { ...i, st: 'need' } : i
        ),
      }));
      showToast('Drafting cancelled');
    },
    [showToast]
  );

  const runScan = useCallback(
    async (isFirst: boolean) => {
      if (busy) return;
      scanAbortRef.current?.abort();
      const controller = new AbortController();
      scanAbortRef.current = controller;

      setBusy(true);
      let idx = 0;
      setScanMessage(SCAN_MESSAGES[0]);
      const interval = window.setInterval(() => {
        idx = (idx + 1) % SCAN_MESSAGES.length;
        setScanMessage(SCAN_MESSAGES[idx]);
      }, 1100);

      setState((prev) => ({
        ...prev,
        last: todayKey(),
        ...(isFirst ? { ob: -1 as OnboardingStep } : {}),
      }));

      try {
        const { items: fresh, run } = await scanOpportunities(
          stateRef.current,
          isFirst ? 'onboarding' : 'manual',
          controller.signal
        );
        if (controller.signal.aborted) return;

        setRuns((prev) => [run, ...prev].slice(0, 12));
        const seenUrls = new Set(stateRef.current.items.map((x) => x.url.toLowerCase()));
        const seenTitles = new Set(stateRef.current.items.map((x) => x.title.toLowerCase()));
        const uniqueFresh = fresh.filter(
          (x) =>
            !seenUrls.has(x.url.toLowerCase()) &&
            !seenTitles.has(x.title.toLowerCase())
        );

        if (uniqueFresh.length > 0) {
          setState((prev) => {
            const currentUrls = new Set(prev.items.map((x) => x.url.toLowerCase()));
            const currentTitles = new Set(prev.items.map((x) => x.title.toLowerCase()));
            const unique = uniqueFresh.filter(
              (x) =>
                !currentUrls.has(x.url.toLowerCase()) &&
                !currentTitles.has(x.title.toLowerCase())
            );
            return {
              ...prev,
              items: [...unique, ...prev.items],
              ob: prev.ob === -1 ? 0 : prev.ob,
            };
          });
          const dupNote =
            run.duplicatesRemoved > 0
              ? ` · ${run.duplicatesRemoved} duplicates removed`
              : '';
          pushNotification(
            `${uniqueFresh.length} new match${uniqueFresh.length > 1 ? 'es' : ''} found`,
            `Top pick: ${uniqueFresh[0].title} (${run.officialCount} official${dupNote})`,
            uniqueFresh[0].id
          );
          showToast(
            `${uniqueFresh.length} new match${uniqueFresh.length > 1 ? 'es' : ''}`,
            'View',
            () => {
              setTab('today');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          );
        } else {
          setState((prev) => ({
            ...prev,
            ob: prev.ob === -1 ? 0 : prev.ob,
          }));
          showToast(
            run.duplicatesRemoved > 0
              ? `No new matches (${run.duplicatesRemoved} skipped)`
              : 'No new matches right now'
          );
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError' || controller.signal.aborted) {
          return;
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Live search failed. Please check your connection and try again.';
        setState((prev) => ({
          ...prev,
          last: '',
          retryAt: Date.now() + 18e5,
          ob: prev.ob === -1 ? 0 : prev.ob,
        }));
        pushNotification('Search could not complete', msg);
        void refreshDiscoveryStatus(false);
      } finally {
        window.clearInterval(interval);
        if (scanAbortRef.current === controller) {
          scanAbortRef.current = null;
        }
        setBusy(false);
      }
    },
    [busy, pushNotification, refreshDiscoveryStatus, showToast]
  );

  const runGenerate = useCallback(
    async (
      targetId: string,
      modeOverride?: 'fill_and_review' | 'submit_approved'
    ) => {
      const targetItem = stateRef.current.items.find((i) => i.id === targetId);
      if (!targetItem) return;

      generateAbortRefs.current.get(targetId)?.abort();
      const controller = new AbortController();
      generateAbortRefs.current.set(targetId, controller);

      setState((prev) => ({
        ...prev,
        items: prev.items.map((i) =>
          i.id === targetId ? { ...i, st: 'busy', stp: 0 } : i
        ),
      }));

      const stepInterval = window.setInterval(() => {
        setState((prev) => ({
          ...prev,
          items: prev.items.map((i) =>
            i.id === targetId && i.st === 'busy'
              ? { ...i, stp: Math.min(3, (i.stp ?? 0) + 1) }
              : i
          ),
        }));
      }, 1100);

      try {
        const pack = await generateApplicationPack(
          targetItem,
          stateRef.current,
          controller.signal
        );
        if (controller.signal.aborted) return;
        const mergedAns: Record<string, string> = { ...(targetItem.ans || {}) };
        if (pack.fieldAnswers) {
          for (const [key, val] of Object.entries(pack.fieldAnswers)) {
            if (typeof val === 'string' && val.trim() && !mergedAns[key]?.trim()) {
              mergedAns[key] = val.trim();
            }
          }
        }
        const readyItem: Opportunity = {
          ...targetItem,
          st: 'ready',
          ans: mergedAns,
          pack,
          dd: targetItem.dd || todayKey(),
        };
        setState((prev) => ({
          ...prev,
          items: prev.items.map((i) => (i.id === targetId ? readyItem : i)),
        }));
        const shouldAutoRun =
          (Boolean(modeOverride) || stateRef.current.autoRunWhenReady !== false) &&
          isSafeHttpsUrl(readyItem.url);
        if (shouldAutoRun) {
          void handleRunAutomationNow(
            readyItem,
            true,
            modeOverride || 'fill_and_review'
          );
        } else {
          pushNotification('Application ready', targetItem.title, targetItem.id);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError' || controller.signal.aborted) {
          return;
        }
        const msg =
          err instanceof Error ? err.message : 'Couldn’t prepare that application.';
        setState((prev) => ({
          ...prev,
          items: prev.items.map((i) =>
            i.id === targetId ? { ...i, st: 'need' } : i
          ),
        }));
        showToast(msg);
      } finally {
        window.clearInterval(stepInterval);
        if (generateAbortRefs.current.get(targetId) === controller) {
          generateAbortRefs.current.delete(targetId);
        }
      }
    },
    [handleRunAutomationNow, pushNotification, showToast]
  );

  // Opt-in auto-apply for newly discovered matches meeting the user's minimum score
  useEffect(() => {
    if (!state.done || !state.autoApplyOnDiscover) return;
    const maxPerRun = Math.max(1, Math.min(5, state.autoApplyMaxPerRun ?? 3));
    const candidates = state.items
      .filter(
        (item) =>
          item.st === 'new' &&
          !item.isCustom &&
          item.match >= state.minMatch &&
          isSafeHttpsUrl(item.url) &&
          !autoAppliedIdsRef.current.has(item.id)
      )
      .slice(0, maxPerRun);
    if (candidates.length === 0) return;

    const existingJobs = automation?.jobs || [];
    for (const item of candidates) {
      const alreadyHasJob = existingJobs.some(
        (j) =>
          j.opportunityId === item.id &&
          j.status !== 'cancelled' &&
          j.mode !== 'scan_fields'
      );
      if (alreadyHasJob) continue;

      if (item.formScanComplete !== true) {
        const scanJob = existingJobs.find(
          (j) =>
            j.opportunityId === item.id &&
            j.mode === 'scan_fields' &&
            j.status !== 'cancelled'
        );
        if (scanJob?.report && scanJob.status !== 'running' && scanJob.status !== 'scheduled') {
          autoAppliedIdsRef.current.add(item.id);
          const missing = missingRequirements(stateRef.current, item);
          setState((prev) => ({
            ...prev,
            items: prev.items.map((i) =>
              i.id === item.id && i.st === 'new' ? { ...i, st: 'need' } : i
            ),
          }));
          pushNotification(
            missing.length > 0
              ? 'Auto-apply paused — details needed'
              : 'Auto-apply paused — form scan incomplete',
            missing.length > 0
              ? `${item.title}: add ${missing.length} required detail${missing.length === 1 ? '' : 's'} before continuing.`
              : `${item.title}: ${scanJob.report.summary || 'Review the form scan and continue manually.'}`,
            item.id
          );
          continue;
        }
        if (!scanJob && !autoApplyScanIdsRef.current.has(item.id)) {
          autoApplyScanIdsRef.current.add(item.id);
          void handleScanFieldsWithPlaywright(item);
        }
        continue;
      }

      autoAppliedIdsRef.current.add(item.id);
      const missing = missingRequirements(stateRef.current, item);
      if (missing.length === 0) {
        void runGenerate(item.id, stateRef.current.autoApplyMode || 'fill_and_review');
      } else {
        setState((prev) => ({
          ...prev,
          items: prev.items.map((i) =>
            i.id === item.id && i.st === 'new' ? { ...i, st: 'need' } : i
          ),
        }));
        pushNotification(
          'Auto-apply paused — details needed',
          `${item.title}: add ${missing.length} missing detail${missing.length === 1 ? '' : 's'} first.`,
          item.id
        );
      }
    }
  }, [
    automation?.jobs,
    handleScanFieldsWithPlaywright,
    pushNotification,
    runGenerate,
    state.autoApplyOnDiscover,
    state.autoApplyMaxPerRun,
    state.done,
    state.items,
    state.minMatch,
  ]);

  // Scheduled deadline reminder & background refresh check
  useEffect(() => {
    const tick = () => {
      const current = stateRef.current;
      if (!current.done) return;

      if (current.rem !== todayKey()) {
        const urgent = current.items.filter((i) => {
          const d = daysUntil(i.deadline);
          return (
            (i.st === 'ready' || i.st === 'need') &&
            d !== null &&
            d >= 0 &&
            d <= 5
          );
        });
        if (urgent.length > 0) {
          setState((prev) => ({ ...prev, rem: todayKey() }));
          const d = daysUntil(urgent[0].deadline);
          pushNotification(
            'Deadline soon',
            `${urgent[0].title} closes in ${d} days`,
            urgent[0].id
          );
        }
      }

      // Periodically sync any newly discovered opportunities, finished runs, and background alerts
      void refreshDiscoveryStatus(true);
      void refreshAutomationStatus(true);
      void refreshServerNotifications(true);
    };

    const interval = window.setInterval(tick, 60_000);
    return () => window.clearInterval(interval);
  }, [
    pushNotification,
    refreshAutomationStatus,
    refreshDiscoveryStatus,
    refreshServerNotifications,
  ]);

  const handleSelectTab = (next: TabKey) => {
    setTab(next);
    if (next === 'inbox' || next === 'today') {
      void refreshDiscoveryStatus(true);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleMulti = (field: 'kinds' | 'dest' | 'domains', value: string) => {
    setState((prev) => {
      const list = prev[field] || [];
      const next = list.includes(value)
        ? list.filter((x) => x !== value)
        : [...list, value];
      return { ...prev, [field]: next };
    });
  };

  const handleToggleNotif = async () => {
    if (stateRef.current.notif) {
      try {
        const delivery = await unsubscribeBrowserPush();
        if (delivery) setNotificationDelivery(delivery);
      } catch {
        // Non-blocking unsubscribe
      }
      setState((prev) => ({ ...prev, notif: false }));
      showToast('Browser push turned off');
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      const granted = permission === 'granted';
      setState((prev) => ({ ...prev, notif: granted }));
      if (!granted) {
        showToast('Browser alerts are blocked here. In-app alerts still work.');
        return;
      }
      if (isWebPushSupported()) {
        try {
          const delivery = await subscribeBrowserPush();
          if (delivery) setNotificationDelivery(delivery);
          showToast('Push notifications enabled');
        } catch {
          showToast('Browser alerts enabled (in-app fallback active)');
        }
      } else {
        showToast('In-app alerts are on.');
      }
    } catch {
      setState((prev) => ({ ...prev, notif: !prev.notif }));
      showToast('In-app alerts are on.');
    }
  };

  const handleTestPush = async () => {
    try {
      const result = await sendTestPushNotification();
      setNotificationDelivery(result.delivery);
      showToast(
        result.sent > 0
          ? 'Test push sent to your device'
          : 'No active push device found. Toggle Notifications off and back on.'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not send test push notification.'
      );
    }
  };

  const handleGoStep = (step: OnboardingStep) => {
    if (
      state.ob === 0 &&
      step > 0 &&
      (!state.p.name?.trim() || !isValidEmail(state.p.email))
    ) {
      showToast('Add your name and a valid email to continue.');
      return;
    }
    setState((prev) => ({ ...prev, ob: step }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartSearching = () => {
    setState((prev) => ({ ...prev, done: true }));
    void runScan(true);
  };

  const handleUndoSkip = (item: Opportunity) => {
    setState((prev) => {
      const rest = prev.items.filter((x) => x.id !== item.id);
      const restored: Opportunity = { ...item, st: 'new' };
      return {
        ...prev,
        items: [restored, ...rest],
      };
    });
  };

  const handleSkip = (item: Opportunity) => {
    setState((prev) => {
      const taste = normalizeTaste(prev.taste);
      const nextTaste = normalizeTaste({
        ...taste,
        recentFeedback: [
          {
            title: item.title,
            ...(item.provider ? { provider: item.provider } : {}),
            ...(item.category ? { category: item.category } : {}),
            action: 'skip',
            at: new Date().toISOString(),
          },
          ...taste.recentFeedback,
        ],
      });
      return {
        ...prev,
        taste: nextTaste,
        items: prev.items.map((x) => (x.id === item.id ? { ...x, st: 'skip' } : x)),
      };
    });

    const shortTitle =
      item.title.length > 26 ? `${item.title.slice(0, 25).trim()}…` : item.title;
    showToast(
      `Skipped ${shortTitle}`,
      'Undo',
      () => handleUndoSkip(item),
      'Hide similar',
      () => setHideSimilarItem(item)
    );
  };

  const handleMuteSimilar = (type: MuteRuleType, value: string, sourceItem: Opportunity) => {
    const clean = value.trim();
    if (!clean) return;
    let skippedExtra = 0;

    setState((prev) => {
      const taste = normalizeTaste(prev.taste);
      const nextTaste = normalizeTaste({
        ...taste,
        mutedProviders:
          type === 'provider' ? [clean, ...taste.mutedProviders] : taste.mutedProviders,
        mutedCategories:
          type === 'category' ? [clean, ...taste.mutedCategories] : taste.mutedCategories,
        mutedKeywords:
          type === 'keyword' ? [clean.toLowerCase(), ...taste.mutedKeywords] : taste.mutedKeywords,
        recentFeedback: [
          {
            title: sourceItem.title,
            ...(sourceItem.provider ? { provider: sourceItem.provider } : {}),
            ...(sourceItem.category ? { category: sourceItem.category } : {}),
            action: 'mute',
            reason: `${type}:${clean}`,
            at: new Date().toISOString(),
          },
          ...taste.recentFeedback,
        ],
      });

      const nextItems = prev.items.map((it) => {
        if (it.st === 'new' && itemMatchesTasteMute(it, nextTaste)) {
          skippedExtra += 1;
          return { ...it, st: 'skip' as const };
        }
        return it;
      });

      return { ...prev, taste: nextTaste, items: nextItems };
    });

    setHideSimilarItem(null);
    showToast(
      skippedExtra > 0
        ? `Muted “${clean}” · hid ${skippedExtra} more`
        : `Muted “${clean}” for future searches`
    );
  };

  const handleApply = (item: Opportunity) => {
    if (countDoneToday(state) >= state.cap) {
      showToast(`Daily limit of ${state.cap} reached. Raise it in Profile.`);
      return;
    }
    setState((prev) => {
      const taste = normalizeTaste(prev.taste);
      const nextTaste = normalizeTaste({
        ...taste,
        likedCategories: item.category
          ? [item.category, ...taste.likedCategories]
          : taste.likedCategories,
        likedProviders:
          item.provider && !item.isCustom
            ? [item.provider, ...taste.likedProviders]
            : taste.likedProviders,
        recentFeedback: [
          {
            title: item.title,
            ...(item.provider ? { provider: item.provider } : {}),
            ...(item.category ? { category: item.category } : {}),
            action: 'like',
            at: new Date().toISOString(),
          },
          ...taste.recentFeedback,
        ],
      });
      return {
        ...prev,
        taste: nextTaste,
        items: prev.items.map((x) =>
          x.id === item.id ? { ...x, st: 'need' } : x
        ),
      };
    });
    setSheetId(item.id);
    if (missingRequirements(state, item).length === 0) {
      void runGenerate(item.id);
    }
  };

  const handleAddCustomOpportunity = (item: Opportunity, startDraft: boolean) => {
    const duplicate = state.items.find(
      (existing) => existing.url.toLowerCase() === item.url.toLowerCase()
    );
    if (duplicate) {
      showToast('That link is already tracked.');
      if (duplicate.st === 'new') {
        handleBringToFront(duplicate.id);
        setTab('today');
      } else {
        setSheetId(duplicate.id);
      }
      return;
    }

    setState((prev) => ({
      ...prev,
      items: [item, ...prev.items],
    }));

    if (startDraft) {
      setSheetId(item.id);
      if (missingRequirements(state, item).length === 0) {
        window.setTimeout(() => void runGenerate(item.id), 40);
      }
    } else {
      setTab('today');
      showToast(`Added ${item.title} to your queue`);
    }
  };

  const handleBringToFront = (id: string) => {
    setState((prev) => {
      const target = prev.items.find((x) => x.id === id);
      if (!target) return prev;
      const rest = prev.items.filter((x) => x.id !== id);
      return { ...prev, items: [target, ...rest] };
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePrepare = async (
    item: Opportunity,
    answers: Record<string, { label: string; value: string }>,
    files: DocumentRecord[],
    extra: { label: string; value: string } | null,
    saveToProfile: boolean,
    rawFiles?: Record<string, File>
  ) => {
    // Persist any newly picked files in parallel (both IndexedDB backup & server storage)
    const uploadedDocs: DocumentRecord[] = await Promise.all(
      files.map(async (doc) => {
        const rawFile = rawFiles?.[doc.k];
        if (!rawFile) return doc;
        const vaultPromise = saveDocBlob(doc.id, rawFile, rawFile.name, rawFile.type);
        try {
          const [saved] = await Promise.all([
            uploadDocumentFile(doc.k, doc.l, rawFile),
            vaultPromise,
          ]);
          return {
            ...doc,
            serverId: saved.id,
            mimeType: saved.mimeType,
            sizeBytes: saved.sizeBytes,
          };
        } catch (err) {
          await vaultPromise;
          showToast(err instanceof Error ? err.message : `Could not upload ${rawFile.name}`);
          return doc;
        }
      })
    );

    setState((prev) => {
      const nextProfile = { ...prev.p };
      const nextExtra = [...prev.extra];
      const nextDocs = [...prev.docs, ...uploadedDocs];
      const nextItemAns = { ...(item.ans || {}) };
      let nextItemReq = [...(item.req || [])];

      Object.entries(answers).forEach(([k, { label, value }]) => {
        nextItemAns[k] = value;
        if (!saveToProfile) return;
        if (k === 'bio' || PROFILE_FIELDS.some((f) => f.key === k)) {
          if (!nextProfile[k]) nextProfile[k] = value;
        } else {
          const existingIdx = nextExtra.findIndex((x) => x.k === k);
          if (existingIdx >= 0) {
            nextExtra[existingIdx] = { ...nextExtra[existingIdx], v: value };
          } else {
            nextExtra.push({ id: uid(), k, l: label, v: value });
          }
        }
      });

      if (extra) {
        const key = 'x_' + uid();
        nextItemAns[key] = extra.value;
        nextItemReq = [...nextItemReq, { k: key, l: extra.label, t: 'text' }];
        if (saveToProfile) {
          nextExtra.push({ id: uid(), k: key, l: extra.label, v: extra.value });
        }
      }

      return {
        ...prev,
        p: nextProfile,
        extra: nextExtra,
        docs: nextDocs,
        items: prev.items.map((x) =>
          x.id === item.id
            ? {
                ...x,
                ans: { ...(x.ans || {}), ...nextItemAns },
                req: nextItemReq,
                docChoices: x.docChoices,
              }
            : x
        ),
      };
    });

    window.setTimeout(() => void runGenerate(item.id), 40);
  };

  const handleOpenItem = (item?: Opportunity) => {
    if (!item) return;
    setQueueOpen(false);
    setAddUrlOpen(false);
    if (item.st === 'new') {
      handleBringToFront(item.id);
    }
    setSheetId(item.id);
  };

  const handleMarkSubmitted = (id: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((i) => (i.id === id ? { ...i, st: 'done' } : i)),
    }));
    const activeJob = (automation?.jobs || []).find(
      (j) =>
        j.opportunityId === id &&
        j.status !== 'cancelled' &&
        j.status !== 'completed'
    );
    if (activeJob) {
      void completeScheduledRun(activeJob.id)
        .then(() => refreshAutomationStatus(false))
        .catch(() => {
          // Non-blocking status sync
        });
    }
    showToast('Marked submitted');
  };

  const handleRestore = (id: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((i) => (i.id === id ? { ...i, st: 'new' } : i)),
    }));
    setSheetId(null);
    showToast('Moved to Matches');
  };

  const handleRemoveItem = (id: string) => {
    const index = state.items.findIndex((i) => i.id === id);
    if (index === -1) return;
    const removed = state.items[index];
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.id !== id),
    }));
    setSheetId(null);
    showToast('Removed', 'Undo', () => {
      setState((prev) => {
        const copy = [...prev.items];
        copy.splice(Math.min(index, copy.length), 0, removed);
        return { ...prev, items: copy };
      });
    });
  };

  const handleAddExtra = (label: string, value: string) => {
    const key =
      'x_' + (label.toLowerCase().replace(/\W+/g, '_') || uid());
    setState((prev) => ({
      ...prev,
      extra: [...prev.extra, { id: uid(), k: key, l: label, v: value }],
    }));
  };

  const handleDeleteExtra = (id: string) => {
    const removed = state.extra.find((x) => x.id === id);
    if (!removed) return;
    setState((prev) => ({
      ...prev,
      extra: prev.extra.filter((x) => x.id !== id),
    }));
    showToast(`Removed ${removed.l}`, 'Undo', () => {
      setState((prev) => ({
        ...prev,
        extra: [...prev.extra, removed],
      }));
    });
  };

  // Profile alternate values (variants) & per-application pickers
  const handleAddVariant = (key: string, label: string, value: string) => {
    setState((prev) => ({
      ...prev,
      variants: [
        ...(prev.variants || []),
        { id: uid(), key, label, value },
      ],
    }));
    showToast(`Saved ${label}`);
  };

  const handleDeleteVariant = (id: string) => {
    const removed = (state.variants || []).find((v) => v.id === id);
    if (!removed) return;
    setState((prev) => ({
      ...prev,
      variants: (prev.variants || []).filter((v) => v.id !== id),
    }));
    showToast(`Removed ${removed.label}`, 'Undo', () => {
      setState((prev) => ({
        ...prev,
        variants: [...(prev.variants || []), removed],
      }));
    });
  };

  const handleSelectFieldChoice = (id: string, key: string, value: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((i) =>
        i.id === id ? { ...i, ans: { ...(i.ans || {}), [key]: value } } : i
      ),
    }));
  };

  const handleSelectDocChoice = (id: string, reqKey: string, docId: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((i) =>
        i.id === id
          ? { ...i, docChoices: { ...(i.docChoices || {}), [reqKey]: docId } }
          : i
      ),
    }));
  };

  // Vault handlers
  const handleAddEssay = (essay: Omit<EssaySnippet, 'id'>) => {
    setState((prev) => ({
      ...prev,
      essays: [{ ...essay, id: uid() }, ...prev.essays],
    }));
    showToast('Essay snippet saved');
  };

  const handleUpdateEssay = (id: string, essay: Omit<EssaySnippet, 'id'>) => {
    setState((prev) => ({
      ...prev,
      essays: prev.essays.map((e) => (e.id === id ? { ...e, ...essay } : e)),
    }));
    showToast('Essay snippet updated');
  };

  const handleDeleteEssay = (id: string) => {
    const removed = state.essays.find((e) => e.id === id);
    if (!removed) return;
    setState((prev) => ({
      ...prev,
      essays: prev.essays.filter((e) => e.id !== id),
    }));
    showToast(`Removed ${removed.title}`, 'Undo', () => {
      setState((prev) => ({
        ...prev,
        essays: [removed, ...prev.essays],
      }));
    });
  };

  const handleAddReferee = (referee: Omit<RefereeRecord, 'id'>) => {
    setState((prev) => ({
      ...prev,
      referees: [...prev.referees, { ...referee, id: uid() }],
    }));
    showToast('Referee saved');
  };

  const handleUpdateReferee = (id: string, referee: Omit<RefereeRecord, 'id'>) => {
    setState((prev) => ({
      ...prev,
      referees: prev.referees.map((r) => (r.id === id ? { ...r, ...referee } : r)),
    }));
    showToast('Referee updated');
  };

  const handleDeleteReferee = (id: string) => {
    const removed = state.referees.find((r) => r.id === id);
    if (!removed) return;
    setState((prev) => ({
      ...prev,
      referees: prev.referees.filter((r) => r.id !== id),
    }));
    showToast(`Removed ${removed.name}`, 'Undo', () => {
      setState((prev) => ({
        ...prev,
        referees: [...prev.referees, removed],
      }));
    });
  };

  const handleAddAward = (award: Omit<AwardRecord, 'id'>) => {
    setState((prev) => ({
      ...prev,
      awards: [{ ...award, id: uid() }, ...prev.awards],
    }));
    showToast('Award saved');
  };

  const handleUpdateAward = (id: string, award: Omit<AwardRecord, 'id'>) => {
    setState((prev) => ({
      ...prev,
      awards: prev.awards.map((a) => (a.id === id ? { ...a, ...award } : a)),
    }));
    showToast('Award updated');
  };

  const handleDeleteAward = (id: string) => {
    const removed = state.awards.find((a) => a.id === id);
    if (!removed) return;
    setState((prev) => ({
      ...prev,
      awards: prev.awards.filter((a) => a.id !== id),
    }));
    showToast(`Removed ${removed.title}`, 'Undo', () => {
      setState((prev) => ({
        ...prev,
        awards: [removed, ...prev.awards],
      }));
    });
  };

  // Sources & Schedule handlers
  const handleToggleSource = (id: string) => {
    setState((prev) => ({
      ...prev,
      sources: prev.sources.map((s) =>
        s.id === id ? { ...s, enabled: !s.enabled } : s
      ),
    }));
  };

  const handleAddSource = (source: Omit<DiscoverySource, 'id' | 'enabled'>) => {
    const exists = state.sources.some(
      (s) => s.url.toLowerCase() === source.url.toLowerCase()
    );
    if (exists) {
      showToast('That source is already on your list.');
      return;
    }
    setState((prev) => ({
      ...prev,
      sources: [...prev.sources, { ...source, id: uid(), enabled: true }],
    }));
    showToast(`Added ${source.name}`);
  };

  const handleDeleteSource = (id: string) => {
    const removed = state.sources.find((s) => s.id === id);
    if (!removed) return;
    setState((prev) => ({
      ...prev,
      sources: prev.sources.filter((s) => s.id !== id),
    }));
    showToast(`Removed ${removed.name}`, 'Undo', () => {
      setState((prev) => ({
        ...prev,
        sources: [...prev.sources, removed],
      }));
    });
  };

  const handleAddDocuments = async (label: string, files: FileList) => {
    const fileList = Array.from(files);
    const additions: DocumentRecord[] = [];
    let failedCount = 0;

    await Promise.all(
      fileList.map(async (file) => {
        const localId = uid();
        const displayLabel = label || file.name.replace(/\.[^.]+$/, '') || 'Document';
        const key = detectDocumentKey(displayLabel, 'doc_' + localId);
        const vaultPromise = saveDocBlob(localId, file, file.name, file.type);
        try {
          const [saved] = await Promise.all([
            uploadDocumentFile(key, displayLabel, file),
            vaultPromise,
          ]);
          additions.push({
            id: localId,
            k: saved.key,
            l: saved.label,
            n: saved.filename,
            serverId: saved.id,
            mimeType: saved.mimeType,
            sizeBytes: saved.sizeBytes,
          });
        } catch (err) {
          await vaultPromise;
          failedCount += 1;
          showToast(err instanceof Error ? err.message : `Could not upload ${file.name}`);
        }
      })
    );

    if (additions.length > 0) {
      setState((prev) => ({ ...prev, docs: [...prev.docs, ...additions] }));
      showToast(
        failedCount > 0
          ? `Uploaded ${additions.length} file${additions.length > 1 ? 's' : ''} (${failedCount} skipped)`
          : `Saved ${additions.length} file${additions.length > 1 ? 's' : ''} for auto-attach`
      );
    }
  };

  const handleDeleteDocument = (id: string) => {
    const removed = state.docs.find((d) => d.id === id);
    if (!removed) return;
    setState((prev) => ({
      ...prev,
      docs: prev.docs.filter((d) => d.id !== id),
    }));
    void deleteDocBlob(removed.id);
    if (removed.serverId) {
      void deleteServerDocument(removed.serverId).catch(() => {
        // Non-blocking cleanup
      });
    }
    showToast(`Removed ${removed.n}`);
  };

  const handleApplyParsedProfile = (
    fields: Record<string, string>,
    awards: Array<{ title: string; issuer: string; year: string; note: string }>
  ) => {
    setState((prev) => {
      const nextProfile = { ...prev.p };
      for (const [k, v] of Object.entries(fields)) {
        if (v.trim()) nextProfile[k] = v.trim();
      }
      const nextAwards =
        awards.length > 0
          ? [
              ...awards.map((a) => ({ ...a, id: uid() })),
              ...prev.awards,
            ]
          : prev.awards;
      return { ...prev, p: nextProfile, awards: nextAwards };
    });
    const fCount = Object.keys(fields).length;
    const aCount = awards.length;
    showToast(
      `Imported ${fCount} field${fCount === 1 ? '' : 's'}${
        aCount > 0 ? ` and ${aCount} award${aCount === 1 ? '' : 's'}` : ''
      }`
    );
  };

  const handleImportBackup = (nextState: VigilState, mode: 'replace' | 'merge') => {
    setState((prev) =>
      mode === 'replace' ? { ...nextState, done: true } : mergeVigilBackup(prev, nextState)
    );
    showToast(mode === 'replace' ? 'Backup restored' : 'Backup merged');
  };

  const handleResetAll = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    window.location.reload();
  };

  const activeSheetItem = sheetId
    ? state.items.find((i) => i.id === sheetId) || null
    : null;

  const waitingItems = state.items.filter((i) => i.st === 'new');
  const isOnboarding = !state.done || state.ob === -1;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--tx)] transition-colors duration-200">
      <main
        className={`pt-safe-top pb-safe-tabs mx-auto min-h-screen w-full px-[16px] lg:px-[28px] lg:pb-[48px] ${
          isOnboarding
            ? 'max-w-[560px] lg:flex lg:max-w-[1040px] lg:items-center lg:py-[36px]'
            : 'max-w-[560px] lg:max-w-[1080px]'
        }`}
      >
        {isOnboarding ? (
          <OnboardingView
            state={state}
            scanMessage={scanMessage}
            onUpdateProfile={(k, v) =>
              setState((prev) => ({ ...prev, p: { ...prev.p, [k]: v } }))
            }
            onUpdateQuery={(q) => setState((prev) => ({ ...prev, q }))}
            onToggleMulti={handleToggleMulti}
            onSetLevel={(level) => setState((prev) => ({ ...prev, level }))}
            onSetWorkMode={(workMode) => setState((prev) => ({ ...prev, workMode }))}
            onToggleAutoSearch={(enabled) =>
              setState((prev) => ({ ...prev, autoSearch: enabled }))
            }
            onToggleAutoApplyOnDiscover={(enabled) =>
              setState((prev) => ({ ...prev, autoApplyOnDiscover: enabled }))
            }
            onSetAutoApplyMode={(mode) =>
              setState((prev) => ({ ...prev, autoApplyMode: mode }))
            }
            onSetCap={(cap) => setState((prev) => ({ ...prev, cap }))}
            onSetTime={(time) => setState((prev) => ({ ...prev, time }))}
            onToggleNotif={handleToggleNotif}
            onGoStep={handleGoStep}
            onStartSearching={handleStartSearching}
          />
        ) : (
          <>
            <TopBar
              activeTab={tab}
              busy={busy}
              unreadCount={unreadCount}
              onSelectTab={handleSelectTab}
              onOpenAddUrl={() => setAddUrlOpen(true)}
              onCancelScan={handleCancelScan}
            />

            <div key={tab} className="anim-view-enter">
            {tab === 'today' && (
              <TodayView
                state={state}
                automationJobs={automation?.jobs || []}
                busy={busy}
                scanMessage={scanMessage}
                onSkip={handleSkip}
                onApply={handleApply}
                onScan={() => void runScan(false)}
                onCancelScan={handleCancelScan}
                onOpenSearch={() => handleSelectTab('search')}
                onOpenProfile={() => handleSelectTab('me')}
                onOpenQueue={() => setQueueOpen(true)}
                onOpenPipe={() => handleSelectTab('pipe')}
                onOpenAddUrl={() => setAddUrlOpen(true)}
                onBringToFront={handleBringToFront}
              />
            )}

            {tab === 'search' && (
              <SearchView
                state={state}
                runs={runs}
                busy={busy}
                scanMessage={scanMessage}
                onRunScan={() => void runScan(false)}
                onCancelScan={handleCancelScan}
                onToggleMulti={handleToggleMulti}
                onSetLevel={(level) => setState((prev) => ({ ...prev, level }))}
                onSetWorkMode={(workMode) => setState((prev) => ({ ...prev, workMode }))}
                onSetFundingPref={(fundingPref) =>
                  setState((prev) => ({ ...prev, fundingPref }))
                }
                onUpdateExcludeKeywords={(excludeKeywords) =>
                  setState((prev) => ({ ...prev, excludeKeywords }))
                }
                onToggleStrictMatch={(enabled) =>
                  setState((prev) => ({ ...prev, strictMatch: enabled }))
                }
                onToggleOfficialOnly={(enabled) =>
                  setState((prev) => ({ ...prev, officialOnly: enabled }))
                }
                onUpdateQuery={(q) => setState((prev) => ({ ...prev, q }))}
                onSetMinMatch={(minMatch) =>
                  setState((prev) => ({ ...prev, minMatch }))
                }
                onOpenItem={handleOpenItem}
                onOpenAddUrl={() => setAddUrlOpen(true)}
                onGoToToday={() => handleSelectTab('today')}
                onOpenSources={() => handleSelectTab('me')}
              />
            )}

            {tab === 'pipe' && (
              <ApplicationsView
                items={state.items}
                automationJobs={automation?.jobs || []}
                onOpen={handleOpenItem}
                onOpenAddUrl={() => setAddUrlOpen(true)}
              />
            )}

            {tab === 'inbox' && (
              <InboxView
                inbox={state.inbox}
                onOpenItem={(id, noteIndex, note) => {
                  if (typeof noteIndex === 'number') handleMarkNotificationRead(noteIndex);
                  if (id || (note && note.level !== 'error' && /new match|match(?:es)? found|search/i.test(note.t))) {
                    void openOpportunityById(id, 'today');
                  }
                }}
                onMarkRead={handleMarkNotificationRead}
                onMarkAllRead={handleMarkAllNotificationsRead}
                onClearInbox={() => {
                  setState((prev) => ({ ...prev, inbox: [] }));
                  void clearServerNotifications().catch(() => {
                    // Non-blocking sync
                  });
                }}
              />
            )}

            {tab === 'me' && (
              <ProfileView
                state={state}
                runs={runs}
                automation={automation}
                autoSearch={state.autoSearch !== false}
                onToggleAutoSearch={(enabled) =>
                  setState((prev) => ({ ...prev, autoSearch: enabled }))
                }
                autoRunWhenReady={state.autoRunWhenReady !== false}
                onToggleAutoRun={(enabled) =>
                  setState((prev) => ({ ...prev, autoRunWhenReady: enabled }))
                }
                autoApplyOnDiscover={Boolean(state.autoApplyOnDiscover)}
                onToggleAutoApplyOnDiscover={(enabled) =>
                  setState((prev) => ({ ...prev, autoApplyOnDiscover: enabled }))
                }
                autoApplyMode={state.autoApplyMode || 'fill_and_review'}
                onSetAutoApplyMode={(mode) =>
                  setState((prev) => ({ ...prev, autoApplyMode: mode }))
                }
                autoApplyMaxPerRun={state.autoApplyMaxPerRun ?? 3}
                onSetAutoApplyMaxPerRun={(count) =>
                  setState((prev) => ({ ...prev, autoApplyMaxPerRun: count }))
                }
                onAddVariant={handleAddVariant}
                onDeleteVariant={handleDeleteVariant}
                onDispatchJob={handleDispatchJob}
                onRetryJob={handleRetryJob}
                onCancelJob={handleCancelJob}
                onOpenOpportunity={(oppId) =>
                  handleOpenItem(state.items.find((i) => i.id === oppId))
                }
                busy={busy}
                onRunScan={() => {
                  void runScan(false).then(() => {
                    setTab('today');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  });
                }}
                onCancelScan={handleCancelScan}
                onUpdateProfile={(k, v) =>
                  setState((prev) => ({ ...prev, p: { ...prev.p, [k]: v } }))
                }
                onUpdateExtra={(id, v) =>
                  setState((prev) => ({
                    ...prev,
                    extra: prev.extra.map((x) =>
                      x.id === id ? { ...x, v } : x
                    ),
                  }))
                }
                onAddExtra={handleAddExtra}
                onDeleteExtra={handleDeleteExtra}
                onAddEssay={handleAddEssay}
                onUpdateEssay={handleUpdateEssay}
                onDeleteEssay={handleDeleteEssay}
                onAddReferee={handleAddReferee}
                onUpdateReferee={handleUpdateReferee}
                onDeleteReferee={handleDeleteReferee}
                onAddAward={handleAddAward}
                onUpdateAward={handleUpdateAward}
                onDeleteAward={handleDeleteAward}
                onToggleSource={handleToggleSource}
                onAddSource={handleAddSource}
                onDeleteSource={handleDeleteSource}
                onSetCadence={(cadence: SearchCadence) =>
                  setState((prev) => ({ ...prev, cadence }))
                }
                onSetMinMatch={(minMatch: number) =>
                  setState((prev) => ({ ...prev, minMatch }))
                }
                onAddDocuments={handleAddDocuments}
                onDeleteDocument={handleDeleteDocument}
                onToggleMulti={handleToggleMulti}
                onSetLevel={(level) => setState((prev) => ({ ...prev, level }))}
                onSetWorkMode={(workMode) => setState((prev) => ({ ...prev, workMode }))}
                onSetFundingPref={(fundingPref) =>
                  setState((prev) => ({ ...prev, fundingPref }))
                }
                onUpdateExcludeKeywords={(excludeKeywords) =>
                  setState((prev) => ({ ...prev, excludeKeywords }))
                }
                onToggleStrictMatch={(enabled) =>
                  setState((prev) => ({ ...prev, strictMatch: enabled }))
                }
                onToggleOfficialOnly={(enabled) =>
                  setState((prev) => ({ ...prev, officialOnly: enabled }))
                }
                onUpdateQuery={(q) => setState((prev) => ({ ...prev, q }))}
                onSetCap={(cap) => setState((prev) => ({ ...prev, cap }))}
                onSetTime={(time) => setState((prev) => ({ ...prev, time }))}
                onToggleNotif={handleToggleNotif}
                onSetTheme={(theme: ThemeMode) =>
                  setState((prev) => ({ ...prev, theme }))
                }
                onSetWritingTone={(writingTone: WritingTone) =>
                  setState((prev) => ({ ...prev, writingTone }))
                }
                onUpdateWritingStyleNote={(writingStyleNote: string) =>
                  setState((prev) => ({ ...prev, writingStyleNote }))
                }
                onApplyParsedProfile={handleApplyParsedProfile}
                onImportBackup={handleImportBackup}
                onResetAll={handleResetAll}
                onNotify={(msg) => showToast(msg)}
                unreadCount={unreadCount}
                onOpenInbox={() => handleSelectTab('inbox')}
                notificationDelivery={notificationDelivery}
                onSendTestPush={handleTestPush}
                onUpdateTaste={(taste) => setState((prev) => ({ ...prev, taste }))}
              />
            )}
            </div>

            <BottomTabs
              activeTab={tab}
              onSelect={handleSelectTab}
            />
          </>
        )}
      </main>

      <Toast
        toast={toast}
        onAction={handleToastAction}
        onSecondaryAction={handleToastSecondaryAction}
        onDismiss={() => setToast(null)}
      />

      <ApplicationSheet
        item={activeSheetItem}
        state={state}
        scheduledJob={
          activeSheetItem
            ? (automation?.jobs || []).find(
                (j) =>
                  j.opportunityId === activeSheetItem.id &&
                  j.status !== 'cancelled'
              ) || null
            : null
        }
        githubDispatchConfigured={Boolean(
          automation?.githubDispatchConfigured || automation?.localRunnerAvailable
        )}
        autoRunWhenReady={state.autoRunWhenReady !== false}
        onToggleAutoRun={(enabled) =>
          setState((prev) => ({ ...prev, autoRunWhenReady: enabled }))
        }
        onRunAutomationNow={(opp) => handleRunAutomationNow(opp, false, 'fill_and_review')}
        onApproveAndSubmit={handleApproveAndSubmit}
        onInspectForm={handleInspectForm}
        onScanFieldsWithPlaywright={handleScanFieldsWithPlaywright}
        onReopenDetails={(id) =>
          setState((prev) => ({
            ...prev,
            items: prev.items.map((i) => (i.id === id ? { ...i, st: 'need' } : i)),
          }))
        }
        onScheduleJob={handleScheduleJob}
        onCancelJob={handleCancelJob}
        onDispatchJob={handleDispatchJob}
        onRetryJob={handleRetryJob}
        onClose={() => setSheetId(null)}
        onPrepare={(item, answers, files, extra, saveToProfile, rawFiles) => {
          void handlePrepare(item, answers, files, extra, saveToProfile, rawFiles);
        }}
        onUpdateStatement={(id, value) =>
          setState((prev) => ({
            ...prev,
            items: prev.items.map((i) =>
              i.id === id && i.pack
                ? { ...i, pack: { ...i.pack, statement: value } }
                : i
            ),
          }))
        }
        onUpdateFieldAnswer={(id, key, value) =>
          setState((prev) => ({
            ...prev,
            items: prev.items.map((i) =>
              i.id === id
                ? {
                    ...i,
                    ans: { ...(i.ans || {}), [key]: value },
                    ...(i.pack?.fieldAnswers
                      ? {
                          pack: {
                            ...i.pack,
                            fieldAnswers: { ...i.pack.fieldAnswers, [key]: value },
                          },
                        }
                      : {}),
                  }
                : i
            ),
          }))
        }
        onRegenerate={(id) => void runGenerate(id)}
        onCancelGenerate={handleCancelGenerate}
        onMarkSubmitted={handleMarkSubmitted}
        onRestore={handleRestore}
        onRemove={handleRemoveItem}
        onSelectFieldChoice={handleSelectFieldChoice}
        onSelectDocChoice={handleSelectDocChoice}
        onNotify={(msg) => showToast(msg)}
      />

      <AddUrlSheet
        open={addUrlOpen}
        state={state}
        onClose={() => setAddUrlOpen(false)}
        onAdd={handleAddCustomOpportunity}
        onNotify={(msg) => showToast(msg)}
      />

      <QueueDrawer
        open={queueOpen}
        items={waitingItems}
        activeId={waitingItems[0]?.id}
        onClose={() => setQueueOpen(false)}
        onSelectFront={handleBringToFront}
        onSkip={handleSkip}
        onOpenAddUrl={() => setAddUrlOpen(true)}
      />

      <HideSimilarSheet
        item={hideSimilarItem}
        waitingItems={waitingItems}
        onClose={() => setHideSimilarItem(null)}
        onUndoSkip={handleUndoSkip}
        onMute={handleMuteSimilar}
      />
    </div>
  );
}
