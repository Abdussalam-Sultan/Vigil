import { useMemo, useState } from 'react';
import { EyeOff, Plus, RotateCcw, X } from 'lucide-react';
import type { Opportunity } from '../../types/vigil';
import { extractQuickMuteKeywords } from '../../utils/vigil';

export type MuteRuleType = 'provider' | 'category' | 'keyword';

interface HideSimilarSheetProps {
  item: Opportunity | null;
  waitingItems: Opportunity[];
  onClose: () => void;
  onUndoSkip: (item: Opportunity) => void;
  onMute: (type: MuteRuleType, value: string, item: Opportunity) => void;
}

export function HideSimilarSheet({
  item,
  waitingItems,
  onClose,
  onUndoSkip,
  onMute,
}: HideSimilarSheetProps) {
  const [customKeyword, setCustomKeyword] = useState('');

  const suggestions = useMemo(() => {
    if (!item) return { providerCount: 0, categoryCount: 0, keywords: [] as Array<{ word: string; count: number }> };
    const provLower = (item.provider || '').trim().toLowerCase();
    const catLower = (item.category || '').trim().toLowerCase();

    const providerCount = provLower
      ? waitingItems.filter((w) => (w.provider || '').trim().toLowerCase().includes(provLower)).length
      : 0;
    const categoryCount = catLower
      ? waitingItems.filter((w) => (w.category || '').trim().toLowerCase() === catLower).length
      : 0;

    const keywords = extractQuickMuteKeywords(item.title, item.provider).map((word) => ({
      word,
      count: waitingItems.filter((w) =>
        `${w.title} ${w.provider} ${w.category || ''}`.toLowerCase().includes(word)
      ).length,
    }));

    return { providerCount, categoryCount, keywords };
  }, [item, waitingItems]);

  if (!item) return null;

  const submitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customKeyword.trim();
    if (clean.length < 2) return;
    setCustomKeyword('');
    onMute('keyword', clean, item);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-[12px] sm:items-center sm:p-[20px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hide-similar-title"
    >
      <div
        className="anim-backdrop-in fixed inset-0 bg-black/35 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div className="vigil-card anim-sheet-up relative z-10 w-full max-w-[420px] rounded-[24px] p-[18px] sm:p-[22px]">
        <div className="mb-[10px] flex items-start justify-between gap-[10px]">
          <div className="min-w-0">
            <h2
              id="hide-similar-title"
              className="font-display m-0 flex items-center gap-[8px] text-[18px] font-bold tracking-[-0.02em] text-[var(--tx)]"
            >
              <EyeOff className="h-[17px] w-[17px] shrink-0 text-[var(--pr)]" />
              Hide similar matches
            </h2>
            <p className="m-0 mt-[3px] line-clamp-1 text-[12.5px] text-[var(--mu)]">
              Skipped: {item.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-[30px] w-[30px] shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[var(--mu)] hover:bg-[var(--s2)] hover:text-[var(--tx)]"
          >
            <X className="h-[15px] w-[15px]" />
          </button>
        </div>

        <div className="flex flex-col gap-[8px]">
          {item.provider?.trim() && (
            <button
              type="button"
              onClick={() => onMute('provider', item.provider.trim(), item)}
              className="vigil-press flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-[10px] rounded-[16px] border border-[var(--bd)] bg-[var(--bg)] px-[14px] py-[10px] text-left hover:border-[var(--pr)]/45 hover:bg-[var(--pl)]/35"
            >
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-[var(--tx)]">
                Mute provider: <span className="text-[var(--pr)]">{item.provider}</span>
              </span>
              {suggestions.providerCount > 0 && (
                <span className="tabular-nums shrink-0 text-[12px] text-[var(--mu)]">
                  -{suggestions.providerCount} queued
                </span>
              )}
            </button>
          )}

          {item.category?.trim() && (
            <button
              type="button"
              onClick={() => onMute('category', item.category!.trim(), item)}
              className="vigil-press flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-[10px] rounded-[16px] border border-[var(--bd)] bg-[var(--bg)] px-[14px] py-[10px] text-left hover:border-[var(--pr)]/45 hover:bg-[var(--pl)]/35"
            >
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-[var(--tx)]">
                Mute type: <span className="text-[var(--pr)]">{item.category}</span>
              </span>
              {suggestions.categoryCount > 0 && (
                <span className="tabular-nums shrink-0 text-[12px] text-[var(--mu)]">
                  -{suggestions.categoryCount} queued
                </span>
              )}
            </button>
          )}

          {suggestions.keywords.length > 0 && (
            <div className="pt-[4px]">
              <div className="mb-[6px] text-[11.5px] font-medium text-[var(--mu)]">
                Or mute a keyword
              </div>
              <div className="flex flex-wrap gap-[6px]">
                {suggestions.keywords.map(({ word, count }) => (
                  <button
                    key={word}
                    type="button"
                    onClick={() => onMute('keyword', word, item)}
                    className="vigil-press inline-flex min-h-[34px] cursor-pointer items-center gap-[5px] rounded-full border border-[var(--bd)] bg-[var(--s)] px-[12px] py-[4px] text-[12.5px] font-medium text-[var(--tx)] hover:border-[var(--pr)]/45 hover:bg-[var(--pl)]/35"
                  >
                    <span>“{word}”</span>
                    {count > 0 && (
                      <span className="tabular-nums text-[11px] text-[var(--mu)]">
                        -{count}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={submitCustom} className="mt-[6px] flex items-center gap-[7px]">
            <input
              type="text"
              value={customKeyword}
              onChange={(e) => setCustomKeyword(e.target.value)}
              placeholder="Custom word or phrase to mute…"
              aria-label="Custom keyword to mute"
              className="h-[38px] min-w-0 flex-1 rounded-full border border-[var(--bd)] bg-[var(--bg)] px-[13px] text-[13px] text-[var(--tx)] outline-none placeholder:text-[var(--mu)] focus:border-[var(--pr)]"
            />
            <button
              type="submit"
              disabled={customKeyword.trim().length < 2}
              className="vigil-press inline-flex h-[38px] shrink-0 cursor-pointer items-center gap-[4px] rounded-full border-0 bg-[var(--pr)] px-[13px] text-[12.5px] font-semibold text-[var(--pt)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Plus className="h-[13.5px] w-[13.5px]" />
              Mute
            </button>
          </form>
        </div>

        <div className="mt-[14px] flex items-center justify-between gap-[8px] border-t border-[var(--bd)]/80 pt-[12px]">
          <button
            type="button"
            onClick={() => {
              onUndoSkip(item);
              onClose();
            }}
            className="vigil-press inline-flex h-[36px] cursor-pointer items-center gap-[5px] rounded-full border-0 bg-transparent px-[10px] text-[12.5px] font-semibold text-[var(--pr)] hover:bg-[var(--pl)]/50"
          >
            <RotateCcw className="h-[13.5px] w-[13.5px]" />
            Undo skip
          </button>
          <button
            type="button"
            onClick={onClose}
            className="vigil-press h-[36px] cursor-pointer rounded-full border border-[var(--bd)] bg-transparent px-[16px] text-[12.5px] font-medium text-[var(--tx)] hover:bg-[var(--s2)]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
