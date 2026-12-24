import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { extractOpportunityUrl } from '../../services/vigilService';
import type { Opportunity, VigilState } from '../../types/vigil';
import {
  formatHostname,
  normalizeHttpsUrl,
  titleFromUrl,
  uid,
} from '../../utils/vigil';
import { ClearableInput } from '../ui/ClearableInput';

interface AddUrlSheetProps {
  open: boolean;
  state: VigilState;
  onClose: () => void;
  onAdd: (item: Opportunity, startDraft: boolean) => void;
  onNotify: (message: string) => void;
}

export function AddUrlSheet({
  open,
  state,
  onClose,
  onAdd,
  onNotify,
}: AddUrlSheetProps) {
  const [closing, setClosing] = useState(false);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [deadline, setDeadline] = useState('');
  const [notes, setNotes] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractedOpp, setExtractedOpp] = useState<Opportunity | null>(null);
  const [extractStatus, setExtractStatus] = useState<string>('');
  const extractAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    setClosing(false);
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
  }, [open]);

  if (!open) return null;

  const reset = () => {
    setUrl('');
    setTitle('');
    setProvider('');
    setCategory('');
    setAmount('');
    setDeadline('');
    setNotes('');
    setExtractedOpp(null);
    setExtractStatus('');
  };

  const handleCancelExtract = () => {
    extractAbortRef.current?.abort();
    extractAbortRef.current = null;
    setExtracting(false);
    setExtractStatus('Extraction cancelled.');
  };

  const handleClose = () => {
    if (closing) return;
    extractAbortRef.current?.abort();
    extractAbortRef.current = null;
    setExtracting(false);
    setClosing(true);
    window.setTimeout(() => {
      setClosing(false);
      onClose();
    }, 170);
  };

  const handleExtract = async () => {
    const normalized = normalizeHttpsUrl(url);
    if (!normalized) {
      onNotify('Paste a valid link first (e.g. https://example.org/scholarship).');
      return;
    }

    extractAbortRef.current?.abort();
    const controller = new AbortController();
    extractAbortRef.current = controller;

    setExtracting(true);
    setExtractStatus('Checking robots rules and reading the official page…');
    try {
      const { opportunity, fetchMethod } = await extractOpportunityUrl(
        normalized,
        state,
        notes.trim(),
        controller.signal
      );
      if (controller.signal.aborted) return;
      setExtractedOpp(opportunity);
      setUrl(opportunity.url);
      setTitle(opportunity.title);
      setProvider(opportunity.provider);
      setCategory(opportunity.category || '');
      setAmount(opportunity.amount === 'See site' ? '' : opportunity.amount);
      setDeadline(opportunity.deadline || '');
      setExtractStatus(
        opportunity.formNotice ||
          (opportunity.formScanStatus === 'js_challenge'
            ? 'This site uses a browser security checkpoint. Save it now, then use Scan in browser (Playwright) or open the link directly.'
            : fetchMethod === 'direct_html'
              ? 'Details extracted from the public announcement.'
              : 'Details extracted from the live announcement page.')
      );
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not read that link automatically. You can enter the details below.';
      setExtractStatus(msg);
      onNotify(msg);
    } finally {
      if (extractAbortRef.current === controller) {
        extractAbortRef.current = null;
      }
      setExtracting(false);
    }
  };

  const handleSubmit = (startDraft: boolean) => {
    const normalized = normalizeHttpsUrl(url);
    if (!normalized) {
      onNotify('Paste a valid link (e.g. https://example.org/scholarship).');
      return;
    }

    const host = formatHostname(normalized);
    const opportunity: Opportunity = extractedOpp
      ? {
          ...extractedOpp,
          st: startDraft ? 'need' : 'new',
          url: normalized,
          title: title.trim() || extractedOpp.title,
          provider: provider.trim() || extractedOpp.provider,
          category: category.trim() || extractedOpp.category,
          amount: amount.trim() || extractedOpp.amount || 'See site',
          deadline: deadline.trim() || extractedOpp.deadline,
          ans: notes.trim() ? { ...extractedOpp.ans, custom_notes: notes.trim() } : extractedOpp.ans,
          isCustom: true,
        }
      : {
          id: uid(),
          st: startDraft ? 'need' : 'new',
          title: title.trim() || titleFromUrl(normalized),
          provider: provider.trim() || host,
          category: category.trim() || undefined,
          amount: amount.trim() || 'See site',
          deadline: deadline.trim(),
          url: normalized,
          tier: 'good',
          match: 80,
          fit: notes.trim()
            ? [notes.trim()]
            : [`Added directly from ${host}`, 'Saved with your current profile for drafting'],
          watch: '',
          minutes: 15,
          req: [],
          formScanStatus: 'needs_browser_scan',
          formNotice: 'Saved without scanning yet. Tap Scan form to pull the exact fields.',
          ans: notes.trim() ? { custom_notes: notes.trim() } : {},
          createdAt: Date.now(),
          isCustom: true,
        };

    reset();
    onClose();
    onAdd(opportunity, startDraft);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add opportunity from link"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className={`fixed inset-0 z-30 flex items-end justify-center bg-[var(--scrim)] backdrop-blur-[2px] lg:items-center lg:p-[24px] ${
        closing ? 'anim-backdrop-out' : 'anim-backdrop-in'
      }`}
    >
      <div
        className={`flex max-h-[92vh] w-full max-w-[560px] flex-col rounded-t-[20px] border border-[var(--bd)] bg-[var(--s)] lg:rounded-[20px] ${
          closing ? 'anim-sheet-down' : 'anim-sheet-up'
        }`}
        style={{ boxShadow: 'var(--sh-menu)' }}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-[10px] mb-[2px] h-[4px] w-[36px] shrink-0 rounded-full bg-[var(--bd-strong)] lg:hidden"
        />

        <div className="flex shrink-0 items-start justify-between gap-[12px] px-[20px] pt-[12px] pb-[12px] lg:pt-[20px]">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[20px] font-bold text-[var(--tx)]">
              Add from link
            </h2>
            <p className="m-0 mt-[2px] text-[13px] leading-[1.45] text-[var(--mu)]">
              Paste any scholarship, internship, grant, or job link.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="flex h-[36px] w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-[9px] border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="vigil-scroll min-h-0 flex-1 overflow-y-auto px-[20px] pb-[20px]">
        <label className="mt-[4px] mb-[5px] block text-[12.5px] font-medium text-[var(--mu)]">
          Opportunity URL
        </label>
        <div className="flex flex-col gap-[8px] sm:flex-row">
          <div className="min-w-0 flex-1">
            <ClearableInput
              type="url"
              value={url}
              onChange={(v) => {
                setUrl(v);
                if (extractedOpp) setExtractedOpp(null);
              }}
              placeholder="https://www.chevening.org/scholarships/"
              ariaLabel="Opportunity URL"
            />
          </div>
          {extracting ? (
            <button
              type="button"
              onClick={handleCancelExtract}
              className="vigil-press min-h-[42px] cursor-pointer whitespace-nowrap shrink-0 rounded-[10px] border border-[var(--bd)] bg-[var(--s)] px-[16px] text-[13.5px] font-semibold text-[var(--tx)] hover:text-[var(--rd)]"
            >
              Cancel
            </button>
          ) : (
            <button
              type="button"
              disabled={!url.trim()}
              onClick={() => void handleExtract()}
              className="vigil-press min-h-[42px] cursor-pointer whitespace-nowrap shrink-0 rounded-[10px] border border-[var(--bd)] bg-[var(--pl)] px-[16px] text-[13.5px] font-semibold text-[var(--pr)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Extract details
            </button>
          )}
        </div>

        {extractStatus && (
          <p className="mt-[8px] mb-0 text-[13px] leading-[1.48] text-[var(--mu)] [overflow-wrap:anywhere]">
            {extractStatus}
          </p>
        )}

        <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
          Title (optional)
        </label>
        <ClearableInput
          value={title}
          onChange={setTitle}
          placeholder="Auto-filled from link if left blank"
        />

        <div className="mt-[14px] grid grid-cols-1 gap-[12px] sm:grid-cols-2">
          <div>
            <label className="mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
              Organization (optional)
            </label>
            <ClearableInput
              value={provider}
              onChange={setProvider}
              placeholder="e.g. Chevening"
            />
          </div>
          <div>
            <label className="mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
              Value (optional)
            </label>
            <ClearableInput
              value={amount}
              onChange={setAmount}
              placeholder="e.g. Fully funded"
            />
          </div>
        </div>

        <div className="mt-[14px] grid grid-cols-1 gap-[12px] sm:grid-cols-2">
          <div>
            <label className="mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
              Category (optional)
            </label>
            <ClearableInput
              value={category}
              onChange={setCategory}
              placeholder="e.g. SIWES placement"
            />
          </div>
          <div>
            <label className="mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
              Deadline (optional)
            </label>
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="vigil-input"
            />
          </div>
        </div>

        <label className="mt-[14px] mb-[5px] block text-[13px] font-medium text-[var(--mu)]">
          Notes or key prompts (optional)
        </label>
        <ClearableInput
          multiline
          minHeight={84}
          value={notes}
          onChange={setNotes}
          placeholder="Paste essay questions, eligibility notes, or announcement text if the site blocks reading"
        />

        </div>

        <div className="pb-safe-sheet shrink-0 border-t border-[var(--bd)] bg-[var(--s)] px-[20px] pt-[12px] lg:rounded-b-[20px] lg:pb-[18px]">
          <div className="flex gap-[8px]">
            <button
              type="button"
              onClick={handleClose}
              className="vigil-press min-h-[44px] cursor-pointer rounded-[10px] border border-[var(--bd)] bg-transparent px-[14px] text-[13.5px] font-semibold text-[var(--mu)] hover:text-[var(--tx)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(false)}
              className="vigil-press min-h-[44px] flex-1 cursor-pointer rounded-[10px] border-0 bg-[var(--s2)] px-[14px] text-[13.5px] font-semibold text-[var(--tx)] hover:opacity-90"
            >
              Save for later
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              className="vigil-press min-h-[44px] flex-[1.25] cursor-pointer rounded-[10px] border-0 bg-[var(--pr)] px-[14px] text-[13.5px] font-semibold text-[var(--pt)] hover:opacity-90"
            >
              Track &amp; draft
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
