import { useEffect, useState } from 'react';
import { ArrowRight, RotateCcw, X } from 'lucide-react';
import { RATING_META } from '../types/evaluator';
import type { MoveRecord } from '../types/evaluator';
import { ChessBadge } from './ChessBadge';
import { evalToPercent, formatEval } from './AdvantageBar';

interface ResultModalProps {
  record: MoveRecord;
  onClose: () => void;
  onContinue?: () => void;
  continueLabel?: string;
}

export function ResultModal({
  record,
  onClose,
  onContinue,
  continueLabel = 'Next Move',
}: ResultModalProps) {
  const meta = RATING_META[record.rating];
  const prevPct = evalToPercent(record.previousEval);
  const nextPct = evalToPercent(record.evalScore);
  const [barPct, setBarPct] = useState(prevPct);

  useEffect(() => {
    setBarPct(prevPct);
    let timer: number | undefined;
    const frame = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => setBarPct(nextPct), 90);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [record.id, prevPct, nextPct]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const deltaText =
    Math.abs(record.evalDelta) < 0.05
      ? '0.0'
      : `${record.evalDelta > 0 ? '+' : ''}${record.evalDelta.toFixed(1)}`;
  const isGain = record.evalDelta >= 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="result-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#1c1f26] border border-white/14 shadow-2xl overflow-hidden animate-modal-rise"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top subtle color-keyed accent hairline (full width, clean) */}
        <div className={`h-1.5 w-full ${meta.bgClass}`} aria-hidden="true" />

        <div className="p-6 sm:p-7">
          {/* Header row with badge + verdict + close */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <ChessBadge rating={record.rating} size="xl" animate />
              <div className="min-w-0">
                <p className="text-xs font-medium text-stone-400">
                  Move {record.moveNumber}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>Live Screen</span>
                </p>
                <h2
                  id="result-modal-title"
                  className={`font-display text-3xl font-semibold tracking-tight leading-tight mt-0.5 ${meta.textClass}`}
                >
                  {meta.label}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close evaluation"
              className="p-2 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-white/8 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Rated action quote paired next to a compact badge */}
          <div className="mt-5 flex items-start gap-3 py-3.5 px-4 rounded-xl bg-white/[0.04] border border-white/8">
            <ChessBadge rating={record.rating} size="sm" className="mt-0.5" />
            <p className="text-sm sm:text-[15px] text-stone-100 leading-relaxed font-medium">
              {record.action}
            </p>
          </div>

          {/* Dynamic Shifting Advantage Bar */}
          <div className="mt-6">
            <div className="flex items-baseline justify-between gap-3 mb-2">
              <span className="text-xs font-medium text-stone-400">
                Advantage shift
              </span>
              <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
                <span className="text-xs text-stone-400">
                  {formatEval(record.previousEval)}
                </span>
                <span className="text-stone-500 text-xs" aria-hidden="true">→</span>
                <span className="text-base font-bold text-stone-100">
                  {formatEval(record.evalScore)}
                </span>
                <span
                  className={`text-xs font-semibold ${
                    Math.abs(record.evalDelta) < 0.05
                      ? 'text-stone-400'
                      : isGain
                        ? 'text-emerald-400'
                        : 'text-red-400'
                  }`}
                >
                  ({deltaText})
                </span>
              </div>
            </div>

            <div className="relative h-5 w-full overflow-hidden rounded-full bg-zinc-800 border border-white/10">
              <div
                className="absolute inset-y-0 left-0 w-full bg-stone-100 transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] origin-left"
                style={{ transform: `scaleX(${barPct / 100})` }}
              />
              {/* Equilibrium center marker */}
              <div
                className="absolute inset-y-0 left-1/2 w-px bg-zinc-500/80"
                aria-hidden="true"
              />
              {/* Previous eval ghost tick so shift is unmistakably visible */}
              <div
                className={`absolute inset-y-0 w-0.5 ${meta.bgClass} transition-opacity duration-500`}
                style={{ left: `${prevPct}%` }}
                aria-hidden="true"
              />
            </div>

            <div className="mt-1.5 flex justify-between text-[11px] font-mono tabular-nums text-stone-500">
              <span>-10.0</span>
              <span>0.0</span>
              <span>+10.0</span>
            </div>
          </div>

          {/* Punchy 1-2 sentence AI commentary */}
          <p className="mt-6 text-[15px] leading-relaxed text-stone-200">
            {record.explanation}
          </p>

          {/* Best move reference line */}
          <div className="mt-4 pt-4 border-t border-white/8 flex items-baseline justify-between gap-4">
            <span className="text-xs font-medium text-stone-400 shrink-0">
              Best move
            </span>
            <span className="text-sm font-semibold text-stone-100 text-right">
              {record.bestMove}
            </span>
          </div>

          {/* Actions */}
          <div className="mt-6 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-stone-300 hover:text-stone-100 hover:bg-white/8 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              Dismiss
            </button>
            {onContinue && (
              <button
                type="button"
                onClick={onContinue}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-950 bg-stone-100 hover:bg-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {continueLabel}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
