import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomTabs } from './components/layout/BottomTabs';
import { TopBar } from './components/layout/TopBar';
import { AddUrlSheet } from './components/sheet/AddUrlSheet';
import { ApplicationSheet } from './components/sheet/ApplicationSheet';
import { QueueDrawer } from './components/sheet/QueueDrawer';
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
  completeScheduledRun,
  deleteServerDocument,
  fetchAutomationStatus,
  fetchDiscoveryStatus,
  generateApplicationPack,
  inspectOpportunityFormUrl,
  scanOpportunities,
  scheduleAutomationRun,
  syncDiscoveryConfig,
  triggerScheduledRunNow,
  uploadDocumentFile,
} from './services/vigilService';
import type {
  AutomationMode,
  AutomationStatusResponse,
  AwardRecord,
  DiscoveryRunLog,
  DiscoverySource,
  DocumentRecord,
  EssaySnippet,
  OnboardingStep,
  Opportunity,
  RefereeRecord,
  SearchCadence,
  TabKey,
  ThemeMode,
  ToastState,
  VigilState,
} from './types/vigil';
import {
  applyTheme,
  countDoneToday,
  daysUntil,
  detectDocumentKey,
  isSafeHttpsUrl,
  isValidEmail,
  loadState,
  missingRequirements,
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
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [addUrlOpen, setAddUrlOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const notifiedJobReportsRef = useRef<Set<string>>(new Set());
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
    state.cadence,
    state.time,
    state.minMatch,
    state.kinds,
    state.level,
    state.dest,
    state.q,
    state.sources,
    state.p.country,
    state.p.school,
    state.p.course,
    state.p.gpa,
  ]);

  // Load server discovery status, run history, and any opportunities found automatically in background
  const refreshDiscoveryStatus = useCallback(async (mergeBackground = false) => {
    try {
      const status = await fetchDiscoveryStatus();
      setRuns(status.runs || []);

      if (mergeBackground && status.recentDiscovered && status.recentDiscovered.length > 0) {
        setState((prev) => {
          const seenUrls = new Set(prev.items.map((x) => x.url.toLowerCase()));
          const seenTitles = new Set(prev.items.map((x) => x.title.toLowerCase()));
          const fresh = status.recentDiscovered!
            .filter(
              (x) =>
                !seenUrls.has((x.url || '').toLowerCase()) &&
                !seenTitles.has((x.title || '').toLowerCase())
            )
            .map((x) => ({ ...x, st: 'new' as const, ans: {} }));

          if (fresh.length === 0) return prev;
          return {
            ...prev,
            items: [...fresh, ...prev.items],
          };
        });
      }
    } catch {
      // Ignore transient status check errors on mount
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

  // Mark inbox items read when entering Inbox tab
  useEffect(() => {
    if (tab === 'inbox' && unreadCount > 0) {
      setState((prev) => ({
        ...prev,
        inbox: prev.inbox.map((n) => (n.r ? n : { ...n, r: 1 })),
      }));
    }
  }, [tab, unreadCount]);

  const showToast = useCallback(
    (message: string, actionLabel?: string, onAction?: () => void) => {
      toastIdRef.current += 1;
      setToast({ id: toastIdRef.current, message, actionLabel, onAction });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(
        () => setToast(null),
        actionLabel ? 5500 : 4200
      );
    },
    []
  );

  const handleToastAction = useCallback(() => {
    if (toast?.onAction) toast.onAction();
    setToast(null);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
  }, [toast]);

  const pushNotification = useCallback(
    (title: string, body: string, id?: string) => {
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
      showToast(title);
      try {
        if (
          stateRef.current.notif &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          new Notification(title, { body });
        }
      } catch {
        // Ignore restricted notification environments
      }
    },
    [showToast]
  );

  const refreshAutomationStatus = useCallback(
    async (notifyNew = false) => {
      try {
        const data = await fetchAutomationStatus();
        setAutomation(data);

        // Merge any real discovered/missing form fields reported by Playwright into the matching opportunity
        const jobsWithFields = (data.jobs || []).filter(
          (j) =>
            (j.report?.discoveredFields && j.report.discoveredFields.length > 0) ||
            (j.report?.missingRequiredFields && j.report.missingRequiredFields.length > 0)
        );
        if (jobsWithFields.length > 0) {
          setState((prev) => {
            let changed = false;
            const nextItems = prev.items.map((item) => {
              const matchJob = jobsWithFields.find((j) => j.opportunityId === item.id);
              if (!matchJob?.report) return item;
              const incoming = [
                ...(matchJob.report.discoveredFields || []),
                ...(matchJob.report.missingRequiredFields || []),
              ];
              if (incoming.length === 0) return item;
              const byKey = new Map<string, (typeof item.req)[number]>();
              for (const f of incoming) {
                if (f?.k && f?.l && !byKey.has(f.k)) {
                  byKey.set(f.k, f);
                }
              }
              const merged = Array.from(byKey.values());
              const prevSig = JSON.stringify((item.req || []).map((r) => `${r.k}:${r.t}:${r.required ? 1 : 0}`));
              const nextSig = JSON.stringify(merged.map((r) => `${r.k}:${r.t}:${r.required ? 1 : 0}`));
              if (prevSig === nextSig && item.formScanStatus === 'verified_html') return item;
              changed = true;
              return {
                ...item,
                req: merged,
                formScanStatus: 'verified_html' as const,
                formNotice:
                  matchJob.report.missingRequiredFields && matchJob.report.missingRequiredFields.length > 0
                    ? `Playwright found ${merged.length} real field${merged.length === 1 ? '' : 's'} — ${matchJob.report.missingRequiredFields.length} required still need your answer.`
                    : `Playwright verified ${merged.length} real form field${merged.length === 1 ? '' : 's'}.`,
              };
            });
            return changed ? { ...prev, items: nextItems } : prev;
          });
        }

        for (const job of data.jobs || []) {
          if (
            (job.status === 'ready_for_review' ||
              job.status === 'action_needed' ||
              job.status === 'error') &&
            job.report?.checkedAt
          ) {
            const key = `${job.id}:${job.report.checkedAt}`;
            if (!notifiedJobReportsRef.current.has(key)) {
              notifiedJobReportsRef.current.add(key);
              if (notifyNew) {
                const heading =
                  job.status === 'ready_for_review'
                    ? 'Application ready to review'
                    : job.status === 'action_needed'
                      ? 'Scheduled run needs you'
                      : 'Scheduled run failed';
                pushNotification(
                  heading,
                  `${job.title}: ${job.report.summary}`,
                  job.opportunityId
                );
              }
            }
          }
        }
      } catch {
        // Ignore transient status fetch issues
      }
    },
    [pushNotification]
  );

  useEffect(() => {
    void refreshAutomationStatus(false);
  }, [refreshAutomationStatus]);

  // Poll faster (every 10s) while any Playwright job is actively running so mobile updates land promptly
  const hasRunningJob = Boolean(
    automation?.jobs?.some((j) => j.status === 'running')
  );
  useEffect(() => {
    if (!hasRunningJob) return;
    const interval = window.setInterval(() => {
      void refreshAutomationStatus(true);
    }, 10_000);
    return () => window.clearInterval(interval);
  }, [hasRunningJob, refreshAutomationStatus]);

  const handleScheduleJob = useCallback(
    async (item: Opportunity, scheduledForIso: string, mode: AutomationMode) => {
      try {
        const job = await scheduleAutomationRun(
          item,
          stateRef.current,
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
            ? 'Started on GitHub Actions. We’ll update you here as soon as Playwright finishes.'
            : result.reason || 'Queued for the next scheduled GitHub Actions run.'
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not start scheduled run.'
        );
      }
    },
    [refreshAutomationStatus, showToast]
  );

  const handleRunAutomationNow = useCallback(
    async (item: Opportunity, autoTriggered = false) => {
      if (!isSafeHttpsUrl(item.url)) {
        if (!autoTriggered) {
          showToast('Add a valid official portal URL before running Playwright.');
        }
        return;
      }
      try {
        const job = await scheduleAutomationRun(
          item,
          stateRef.current,
          new Date().toISOString(),
          'fill_and_review'
        );
        const dispatch = await triggerScheduledRunNow(job.id);
        await refreshAutomationStatus(false);
        if (dispatch.dispatched) {
          pushNotification(
            autoTriggered
              ? 'Playwright started filling your form'
              : 'Filling your form now',
            `${item.title}: opening the portal, filling matching fields, and pausing before Submit.`,
            item.id
          );
        } else {
          pushNotification(
            autoTriggered
              ? 'Draft ready — queued for Playwright'
              : 'Queued for Playwright auto-fill',
            `${item.title}: will run on the next GitHub Actions check. Add GITHUB_TOKEN & GITHUB_REPO for instant runs.`,
            item.id
          );
        }
      } catch (err) {
        if (!autoTriggered) {
          showToast(
            err instanceof Error ? err.message : 'Could not start Playwright form fill.'
          );
        }
      }
    },
    [pushNotification, refreshAutomationStatus, showToast]
  );

  const handleInspectForm = useCallback(
    async (item: Opportunity) => {
      if (!isSafeHttpsUrl(item.url)) {
        showToast('Add a valid official portal URL first.');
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
              formNotice: result.notice,
              applyLinks: result.applyLinks,
            };
          }),
        }));
        showToast(
          result.fields.length > 0
            ? `Found ${result.fields.length} real form field${result.fields.length === 1 ? '' : 's'}`
            : result.formScanStatus === 'js_challenge'
              ? 'Site requires a real browser check. Try Scan in browser.'
              : 'No static HTML fields found — try Scan in browser.'
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not inspect the form right now.'
        );
      }
    },
    [showToast]
  );

  const handleScanFieldsWithPlaywright = useCallback(
    async (item: Opportunity) => {
      if (!isSafeHttpsUrl(item.url)) {
        showToast('Add a valid official portal URL first.');
        return;
      }
      try {
        const job = await scheduleAutomationRun(
          item,
          stateRef.current,
          new Date().toISOString(),
          'scan_fields'
        );
        const dispatch = await triggerScheduledRunNow(job.id);
        await refreshAutomationStatus(false);
        showToast(
          dispatch.dispatched
            ? 'Playwright is scanning the live form. Exact fields will appear here shortly.'
            : 'Queued form scan for the next GitHub Actions run.'
        );
      } catch (err) {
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

        if (fresh.length > 0) {
          setState((prev) => {
            const seenUrls = new Set(prev.items.map((x) => x.url.toLowerCase()));
            const seenTitles = new Set(prev.items.map((x) => x.title.toLowerCase()));
            const unique = fresh.filter(
              (x) =>
                !seenUrls.has(x.url.toLowerCase()) &&
                !seenTitles.has(x.title.toLowerCase())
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
            `${fresh.length} new match${fresh.length > 1 ? 'es' : ''} found`,
            `Top pick: ${fresh[0].title} (${run.officialCount} official${dupNote})`
          );
          showToast(
            `${fresh.length} new match${fresh.length > 1 ? 'es' : ''} found`,
            'View on Today',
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
              ? `No new matches (${run.duplicatesRemoved} duplicates skipped).`
              : 'No new matches right now. Try broadening your filters.'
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
    async (targetId: string) => {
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
        const readyItem: Opportunity = {
          ...targetItem,
          st: 'ready',
          pack,
          dd: targetItem.dd || todayKey(),
        };
        setState((prev) => ({
          ...prev,
          items: prev.items.map((i) => (i.id === targetId ? readyItem : i)),
        }));
        const shouldAutoRun =
          stateRef.current.autoRunWhenReady !== false &&
          isSafeHttpsUrl(readyItem.url);
        if (shouldAutoRun) {
          void handleRunAutomationNow(readyItem, true);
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

      // Periodically sync any newly discovered opportunities and finished automation runs
      void refreshDiscoveryStatus(true);
      void refreshAutomationStatus(true);
    };

    const interval = window.setInterval(tick, 60_000);
    return () => window.clearInterval(interval);
  }, [pushNotification, refreshAutomationStatus, refreshDiscoveryStatus]);

  const handleSelectTab = (next: TabKey) => {
    setTab(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleMulti = (field: 'kinds' | 'dest', value: string) => {
    setState((prev) => {
      const list = prev[field];
      const next = list.includes(value)
        ? list.filter((x) => x !== value)
        : [...list, value];
      return { ...prev, [field]: next };
    });
  };

  const handleToggleNotif = async () => {
    try {
      const permission = await Notification.requestPermission();
      const granted = permission === 'granted';
      setState((prev) => ({ ...prev, notif: granted }));
      if (!granted) {
        showToast('Browser alerts are blocked here. In-app alerts still work.');
      }
    } catch {
      setState((prev) => ({ ...prev, notif: !prev.notif }));
      showToast('In-app alerts are on.');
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

  const handleSkip = (item: Opportunity) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((x) => (x.id === item.id ? { ...x, st: 'skip' } : x)),
    }));
    showToast('Skipped', 'Undo', () => {
      setState((prev) => ({
        ...prev,
        items: prev.items.map((x) =>
          x.id === item.id ? { ...x, st: 'new' } : x
        ),
      }));
    });
  };

  const handleApply = (item: Opportunity) => {
    if (countDoneToday(state) >= state.cap) {
      showToast(`Daily limit of ${state.cap} reached. Raise it in Profile.`);
      return;
    }
    setState((prev) => ({
      ...prev,
      items: prev.items.map((x) =>
        x.id === item.id ? { ...x, st: 'need' } : x
      ),
    }));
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
    // Persist any newly picked files on the server so Playwright can auto-attach them
    const uploadedDocs: DocumentRecord[] = [];
    for (const doc of files) {
      const rawFile = rawFiles?.[doc.k];
      if (rawFile) {
        try {
          const saved = await uploadDocumentFile(doc.k, doc.l, rawFile);
          uploadedDocs.push({
            ...doc,
            serverId: saved.id,
            mimeType: saved.mimeType,
            sizeBytes: saved.sizeBytes,
          });
        } catch (err) {
          showToast(err instanceof Error ? err.message : `Could not upload ${rawFile.name}`);
          uploadedDocs.push(doc);
        }
      } else {
        uploadedDocs.push(doc);
      }
    }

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
          x.id === item.id ? { ...x, ans: nextItemAns, req: nextItemReq } : x
        ),
      };
    });

    window.setTimeout(() => void runGenerate(item.id), 40);
  };

  const handleOpenItem = (item?: Opportunity) => {
    if (!item) return;
    if (item.st === 'new') {
      handleBringToFront(item.id);
      setTab('today');
      setSheetId(null);
    } else {
      setSheetId(item.id);
    }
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
    showToast('Nice work. Marked as submitted.');
  };

  const handleRestore = (id: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((i) => (i.id === id ? { ...i, st: 'new' } : i)),
    }));
    setSheetId(null);
    showToast('Moved back to Today');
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

    for (const file of fileList) {
      const displayLabel = label || file.name.replace(/\.[^.]+$/, '') || 'Document';
      const key = detectDocumentKey(displayLabel, 'doc_' + uid());
      try {
        const saved = await uploadDocumentFile(key, displayLabel, file);
        additions.push({
          id: uid(),
          k: saved.key,
          l: saved.label,
          n: saved.filename,
          serverId: saved.id,
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
        });
      } catch (err) {
        failedCount += 1;
        showToast(err instanceof Error ? err.message : `Could not upload ${file.name}`);
      }
    }

    if (additions.length > 0) {
      setState((prev) => ({ ...prev, docs: [...prev.docs, ...additions] }));
      showToast(
        failedCount > 0
          ? `Uploaded ${additions.length} file${additions.length > 1 ? 's' : ''} (${failedCount} skipped)`
          : `Uploaded ${additions.length} file${additions.length > 1 ? 's' : ''} for auto-attach`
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
    if (removed.serverId) {
      void deleteServerDocument(removed.serverId).catch(() => {
        // Non-blocking cleanup
      });
    }
    showToast(`Removed ${removed.n}`);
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
          isOnboarding ? 'max-w-[560px]' : 'max-w-[560px] lg:max-w-[1080px]'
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
                busy={busy}
                scanMessage={scanMessage}
                onSkip={handleSkip}
                onApply={handleApply}
                onScan={() => void runScan(false)}
                onCancelScan={handleCancelScan}
                onOpenSearch={() => handleSelectTab('search')}
                onOpenProfile={() => handleSelectTab('me')}
                onOpenQueue={() => setQueueOpen(true)}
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
                onOpenItem={(id) =>
                  handleOpenItem(state.items.find((i) => i.id === id))
                }
                onClearInbox={() => setState((prev) => ({ ...prev, inbox: [] }))}
              />
            )}

            {tab === 'me' && (
              <ProfileView
                state={state}
                runs={runs}
                automation={automation}
                autoRunWhenReady={state.autoRunWhenReady !== false}
                onToggleAutoRun={(enabled) =>
                  setState((prev) => ({ ...prev, autoRunWhenReady: enabled }))
                }
                onDispatchJob={handleDispatchJob}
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
                onUpdateQuery={(q) => setState((prev) => ({ ...prev, q }))}
                onSetCap={(cap) => setState((prev) => ({ ...prev, cap }))}
                onSetTime={(time) => setState((prev) => ({ ...prev, time }))}
                onToggleNotif={handleToggleNotif}
                onSetTheme={(theme: ThemeMode) =>
                  setState((prev) => ({ ...prev, theme }))
                }
                onResetAll={handleResetAll}
                onNotify={(msg) => showToast(msg)}
              />
            )}
            </div>

            <BottomTabs
              activeTab={tab}
              unreadCount={unreadCount}
              onSelect={handleSelectTab}
            />
          </>
        )}
      </main>

      <Toast toast={toast} onAction={handleToastAction} />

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
        githubDispatchConfigured={Boolean(automation?.githubDispatchConfigured)}
        autoRunWhenReady={state.autoRunWhenReady !== false}
        onToggleAutoRun={(enabled) =>
          setState((prev) => ({ ...prev, autoRunWhenReady: enabled }))
        }
        onRunAutomationNow={(opp) => handleRunAutomationNow(opp, false)}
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
        onRegenerate={(id) => void runGenerate(id)}
        onCancelGenerate={handleCancelGenerate}
        onMarkSubmitted={handleMarkSubmitted}
        onRestore={handleRestore}
        onRemove={handleRemoveItem}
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
    </div>
  );
}
