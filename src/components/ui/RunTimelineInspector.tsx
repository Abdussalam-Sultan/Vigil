import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Terminal,
  X,
} from 'lucide-react';
import type {
  AutomationConsoleEntry,
  AutomationJobSummary,
  AutomationStepArtifact,
} from '../../types/vigil';
import { isSafeHttpsUrl } from '../../utils/vigil';
import { CustomSelect } from './CustomSelect';

interface RunTimelineInspectorProps {
  jobs: AutomationJobSummary[];
  initialJobId?: string;
}

const STATUS_SHORT: Record<AutomationJobSummary['status'], string> = {
  scheduled: 'Scheduled',
  running: 'Running',
  ready_for_review: 'Ready',
  action_needed: 'Needs help',
  completed: 'Submitted',
  cancelled: 'Cancelled',
  error: 'Failed',
};

function formatTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function screenshotUrl(jobId: string, shotId: string): string {
  return `/api/automation/jobs/${encodeURIComponent(jobId)}/screenshots/${encodeURIComponent(shotId)}`;
}

interface TimelineNode {
  id: string;
  title: string;
  at: string;
  note?: string;
  tone: 'ok' | 'warn' | 'error' | 'muted';
  screenshotId?: string;
}

export function RunTimelineInspector({ jobs, initialJobId }: RunTimelineInspectorProps) {
  const [selectedJobId, setSelectedJobId] = useState<string>(
    initialJobId && jobs.some((j) => j.id === initialJobId)
      ? initialJobId
      : jobs[0]?.id || ''
  );
  const [mode, setMode] = useState<'timeline' | 'console'>('timeline');
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  useEffect(() => {
    if (initialJobId && jobs.some((j) => j.id === initialJobId)) {
      setSelectedJobId(initialJobId);
      setLightboxIdx(null);
    }
  }, [initialJobId]);

  useEffect(() => {
    if (jobs.length === 0) {
      setSelectedJobId('');
      return;
    }
    if (!jobs.some((j) => j.id === selectedJobId)) {
      setSelectedJobId(jobs[0].id);
      setLightboxIdx(null);
    }
  }, [jobs, selectedJobId]);

  const activeJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) || jobs[0] || null,
    [jobs, selectedJobId]
  );

  const selectOptions = useMemo(
    () =>
      jobs.slice(0, 12).map((job) => ({
        value: job.id,
        label: `${job.title.slice(0, 38)}${job.title.length > 38 ? '…' : ''} · ${STATUS_SHORT[job.status]}`,
      })),
    [jobs]
  );

  const nodes: TimelineNode[] = useMemo(() => {
    if (!activeJob) return [];
    const artifacts: AutomationStepArtifact[] = activeJob.stepArtifacts || [];
    if (artifacts.length > 0) {
      return artifacts.map((a) => ({
        id: a.id,
        title: a.title,
        at: a.at,
        note: a.note,
        screenshotId: a.screenshotId,
        tone:
          a.step === 'error'
            ? 'error'
            : a.title.toLowerCase().includes('review') || a.step === 'action_needed'
              ? 'warn'
              : 'ok',
      }));
    }
    // Graceful fallback for older runs without step screenshots
    const log = activeJob.progress?.log || [];
    return log.map((entry, idx) => ({
      id: `log_${idx}_${entry.at}`,
      title: entry.message,
      at: entry.at,
      tone:
        idx === log.length - 1
          ? activeJob.status === 'error'
            ? 'error'
            : activeJob.status === 'action_needed'
              ? 'warn'
              : activeJob.status === 'running'
                ? 'muted'
                : 'ok'
          : 'ok',
    }));
  }, [activeJob]);

  const shotNodes = useMemo(
    () => nodes.filter((n) => Boolean(n.screenshotId)),
    [nodes]
  );

  const consoleLogs: AutomationConsoleEntry[] = activeJob?.consoleLogs || [];
  const issueCount = useMemo(
    () => consoleLogs.filter((l) => l.level === 'warn' || l.level === 'error').length,
    [consoleLogs]
  );
  const visibleLogs = useMemo(
    () =>
      onlyIssues
        ? consoleLogs.filter((l) => l.level === 'warn' || l.level === 'error')
        : consoleLogs,
    [consoleLogs, onlyIssues]
  );

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight' && shotNodes.length > 1) {
        setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % shotNodes.length));
      }
      if (e.key === 'ArrowLeft' && shotNodes.length > 1) {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev - 1 + shotNodes.length) % shotNodes.length
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, shotNodes.length]);

  if (!activeJob) {
    return null;
  }

  const runLink = activeJob.report?.artifactRunUrl || activeJob.actionsUrl;
  const activeShot = lightboxIdx !== null ? shotNodes[lightboxIdx] : null;

  return (
    <>
      <div className="vigil-card rounded-[22px] p-[18px] sm:p-[22px]">
        <div className="mb-[12px] flex items-center justify-between gap-[10px]">
          <h2 className="font-display text-[15.5px] font-semibold text-[var(--tx)]">
            Run inspector
          </h2>
          <div className="inline-flex rounded-full border border-[var(--bd)] bg-[var(--s2)]/80 p-[3px]">
            <button
              type="button"
              onClick={() => setMode('timeline')}
              className={`h-[28px] cursor-pointer rounded-full border-0 px-[11px] text-[12px] font-medium transition-colors ${
                mode === 'timeline'
                  ? 'bg-[var(--s)] font-semibold text-[var(--tx)] shadow-xs'
                  : 'bg-transparent text-[var(--mu)] hover:text-[var(--tx)]'
              }`}
            >
              Timeline
            </button>
            <button
              type="button"
              onClick={() => setMode('console')}
              className={`inline-flex h-[28px] cursor-pointer items-center gap-[4px] rounded-full border-0 px-[11px] text-[12px] font-medium transition-colors ${
                mode === 'console'
                  ? 'bg-[var(--s)] font-semibold text-[var(--tx)] shadow-xs'
                  : 'bg-transparent text-[var(--mu)] hover:text-[var(--tx)]'
              }`}
            >
              Console
              {consoleLogs.length > 0 && (
                <span className="tabular-nums text-[11px] text-[var(--mu)]">
                  {consoleLogs.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {jobs.length > 1 && (
          <div className="mb-[14px]">
            <CustomSelect
              value={activeJob.id}
              onChange={(id) => {
                setSelectedJobId(id);
                setLightboxIdx(null);
              }}
              options={selectOptions}
              ariaLabel="Select run to inspect"
              size="sm"
            />
          </div>
        )}

        {mode === 'timeline' ? (
          nodes.length === 0 ? (
            <p className="m-0 py-[16px] text-center text-[13px] text-[var(--mu)]">
              No steps recorded yet.
            </p>
          ) : (
            <div className="flex flex-col">
              {nodes.map((node, idx) => {
                const isLast = idx === nodes.length - 1;
                const dotColor =
                  node.tone === 'error'
                    ? 'bg-[var(--rd)]'
                    : node.tone === 'warn'
                      ? 'bg-[var(--am)]'
                      : node.tone === 'muted'
                        ? 'bg-[var(--mu)]'
                        : 'bg-[var(--pr)]';
                const shotIndex = node.screenshotId
                  ? shotNodes.findIndex((s) => s.id === node.id)
                  : -1;

                return (
                  <div key={node.id} className="relative flex gap-[12px] pb-[14px] last:pb-0">
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className="absolute top-[14px] bottom-[2px] left-[4.5px] w-[1px] bg-[var(--bd)]"
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className={`relative mt-[6px] h-[10px] w-[10px] shrink-0 rounded-full ${dotColor}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-[10px]">
                        <span className="min-w-0 text-[13.5px] font-medium leading-[1.35] text-[var(--tx)] [overflow-wrap:anywhere]">
                          {node.title}
                        </span>
                        <span className="tabular-nums shrink-0 text-[11px] text-[var(--mu)]">
                          {formatTime(node.at)}
                        </span>
                      </div>
                      {node.note && (
                        <p className="m-0 mt-[2px] truncate text-[12px] text-[var(--mu)]">
                          {node.note}
                        </p>
                      )}
                      {node.screenshotId && (
                        <button
                          type="button"
                          onClick={() => setLightboxIdx(shotIndex >= 0 ? shotIndex : 0)}
                          className="group relative mt-[8px] block w-full max-w-[260px] cursor-pointer overflow-hidden rounded-[12px] border border-[var(--bd)] bg-[var(--bg)] p-0 transition-colors hover:border-[var(--pr)]/60"
                        >
                          <img
                            src={screenshotUrl(activeJob.id, node.screenshotId)}
                            alt={node.title}
                            loading="lazy"
                            className="aspect-[16/10] w-full object-cover object-top"
                          />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {shotNodes.length === 0 && runLink && isSafeHttpsUrl(runLink) && (
                <a
                  href={runLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-[10px] inline-flex items-center gap-[5px] border-t border-[var(--bd)] pt-[10px] text-[12.5px] font-medium text-[var(--pr)] no-underline hover:underline"
                >
                  <ImageIcon className="h-[13.5px] w-[13.5px]" />
                  Open run screenshot
                  <ArrowUpRight className="h-[12.5px] w-[12.5px]" />
                </a>
              )}
            </div>
          )
        ) : (
          <div>
            {issueCount > 0 && (
              <div className="mb-[10px] flex items-center gap-[6px]">
                <button
                  type="button"
                  onClick={() => setOnlyIssues(false)}
                  className={`h-[26px] cursor-pointer rounded-full border px-[10px] text-[11.5px] font-medium ${
                    !onlyIssues
                      ? 'border-[var(--pr)]/40 bg-[var(--pl)] text-[var(--pr)]'
                      : 'border-[var(--bd)] bg-[var(--bg)] text-[var(--mu)]'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyIssues(true)}
                  className={`h-[26px] cursor-pointer rounded-full border px-[10px] text-[11.5px] font-medium ${
                    onlyIssues
                      ? 'border-[var(--am)]/40 bg-[var(--warn-bg)] text-[var(--warn-tx)]'
                      : 'border-[var(--bd)] bg-[var(--bg)] text-[var(--mu)]'
                  }`}
                >
                  Issues ({issueCount})
                </button>
              </div>
            )}

            {visibleLogs.length === 0 ? (
              <div className="flex flex-col items-center gap-[6px] py-[18px] text-center text-[13px] text-[var(--mu)]">
                <Terminal className="h-[16px] w-[16px] opacity-60" />
                <span>No console output recorded.</span>
              </div>
            ) : (
              <div className="flex max-h-[260px] flex-col divide-y divide-[var(--bd)]/70 overflow-y-auto rounded-[12px] border border-[var(--bd)] bg-[var(--bg)] px-[12px] py-[4px] font-mono text-[11.5px] leading-[1.45]">
                {visibleLogs.map((entry, idx) => {
                  const dot =
                    entry.level === 'error'
                      ? 'bg-[var(--rd)]'
                      : entry.level === 'warn'
                        ? 'bg-[var(--am)]'
                        : entry.level === 'info'
                          ? 'bg-[var(--pr)]'
                          : 'bg-[var(--mu)]/70';
                  return (
                    <div key={`${entry.at}-${idx}`} className="flex items-start gap-[8px] py-[7px]">
                      <span
                        aria-hidden="true"
                        className={`mt-[5px] h-[6px] w-[6px] shrink-0 rounded-full ${dot}`}
                      />
                      <span className="min-w-0 flex-1 text-[var(--tx)] [overflow-wrap:anywhere]">
                        {entry.text}
                      </span>
                      <span className="tabular-nums shrink-0 text-[10.5px] text-[var(--mu)]">
                        {formatTime(entry.at)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Screenshot Lightbox */}
      {activeShot && activeShot.screenshotId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeShot.title}
          onClick={() => setLightboxIdx(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-[16px] backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="vigil-card relative flex max-h-[90vh] w-full max-w-[920px] flex-col overflow-hidden rounded-[22px] p-[14px]"
          >
            <div className="mb-[10px] flex items-center justify-between gap-[10px]">
              <div className="min-w-0">
                <div className="truncate text-[14px] font-semibold text-[var(--tx)]">
                  {activeShot.title}
                </div>
                <div className="tabular-nums text-[11.5px] text-[var(--mu)]">
                  {formatTime(activeShot.at)}
                  {shotNodes.length > 1 && lightboxIdx !== null
                    ? ` · ${lightboxIdx + 1}/${shotNodes.length}`
                    : ''}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-[6px]">
                {shotNodes.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous screenshot"
                      onClick={() =>
                        setLightboxIdx((prev) =>
                          prev === null ? 0 : (prev - 1 + shotNodes.length) % shotNodes.length
                        )
                      }
                      className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full border border-[var(--bd)] bg-[var(--s)] text-[var(--tx)]"
                    >
                      <ChevronLeft className="h-[15px] w-[15px]" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next screenshot"
                      onClick={() =>
                        setLightboxIdx((prev) =>
                          prev === null ? 0 : (prev + 1) % shotNodes.length
                        )
                      }
                      className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full border border-[var(--bd)] bg-[var(--s)] text-[var(--tx)]"
                    >
                      <ChevronRight className="h-[15px] w-[15px]" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  aria-label="Close screenshot"
                  onClick={() => setLightboxIdx(null)}
                  className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-full border border-[var(--bd)] bg-[var(--s)] text-[var(--tx)]"
                >
                  <X className="h-[15px] w-[15px]" />
                </button>
              </div>
            </div>
            <img
              src={screenshotUrl(activeJob.id, activeShot.screenshotId)}
              alt={activeShot.title}
              className="max-h-[75vh] w-full rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
}
