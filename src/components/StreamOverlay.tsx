import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { RATING_META } from '../types/evaluator';
import type { MoveRecord, OverlayCorner } from '../types/evaluator';
import { ChessBadge } from './ChessBadge';
import { evalToPercent, formatEval } from './AdvantageBar';

interface StreamOverlayProps {
  record: MoveRecord | null;
  isAnalyzing: boolean;
  corner?: OverlayCorner;
  standalone?: boolean;
  onDismiss?: () => void;
}

const CORNER_CLASSES: Record<OverlayCorner, string> = {
  'top-left': 'top-4 left-4',
  'top-right': 'top-4 right-4',
  'bottom-left': 'bottom-4 left-4',
  'bottom-right': 'bottom-4 right-4',
};

export function StreamOverlay({
  record,
  isAnalyzing,
  corner = 'top-right',
  standalone = false,
  onDismiss,
}: StreamOverlayProps) {
  const [barPct, setBarPct] = useState(50);

  useEffect(() => {
    if (!record) return;
    const prevPct = evalToPercent(record.previousEval);
    const nextPct = evalToPercent(record.evalScore);
    setBarPct(prevPct);
    let timer: number | undefined;
    const frame = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => setBarPct(nextPct), 90);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [record]);

  const positionClass = standalone
    ? 'w-full h-full flex items-center justify-center p-2 bg-[#14161b]'
    : `absolute z-20 ${CORNER_CLASSES[corner]} w-[min(360px,calc(100%-2rem))] pointer-events-auto`;

  if (!isAnalyzing && !record) {
    if (!standalone) return null;
    return (
      <div className={positionClass}>
        <div className="w-full rounded-xl bg-[#1c1f26] border border-white/12 p-5 text-center">
          <p className="font-display text-lg font-semibold text-stone-100">
            Waiting for next move
          </p>
          <p className="mt-1 text-xs text-stone-400">
            Click Analyze Frame or turn on Auto-Eval in Tempo.
          </p>
        </div>
      </div>
    );
  }

  if (isAnalyzing) {
    return (
      <div className={positionClass} role="status" aria-live="polite">
        <div className="w-full rounded-2xl bg-[#14161b]/92 backdrop-blur-md border border-white/16 shadow-2xl px-4 py-3.5 animate-modal-rise">
          <div className="flex items-center gap-3.5">
            <div className="flex items-end gap-1 h-7 shrink-0" aria-hidden="true">
              <span
                className="w-1.5 h-full rounded-xs bg-teal-400 animate-bar-wave"
                style={{ animationDelay: '0ms' }}
              />
              <span
                className="w-1.5 h-full rounded-xs bg-blue-400 animate-bar-wave"
                style={{ animationDelay: '150ms' }}
              />
              <span
                className="w-1.5 h-full rounded-xs bg-emerald-400 animate-bar-wave"
                style={{ animationDelay: '300ms' }}
              />
              <span
                className="w-1.5 h-full rounded-xs bg-yellow-400 animate-bar-wave"
                style={{ animationDelay: '450ms' }}
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-base font-semibold text-stone-100 leading-tight">
                AI is analyzing...
              </p>
              <p className="text-xs text-stone-400 mt-0.5 truncate">
                Reading current frame
              </p>
            </div>
          </div>
          <div className="relative mt-3 h-1 w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <div className="h-full w-2/5 rounded-full bg-stone-200/80 animate-scan-shift" />
          </div>
        </div>
      </div>
    );
  }

  if (!record) return null;

  const meta = RATING_META[record.rating];
  const prevPct = evalToPercent(record.previousEval);
  const isGain = record.evalDelta >= 0;
  const deltaText =
    Math.abs(record.evalDelta) < 0.05
      ? '0.0'
      : `${record.evalDelta > 0 ? '+' : ''}${record.evalDelta.toFixed(1)}`;

  return (
    <div
      key={record.id}
      className={positionClass}
      role="status"
      aria-live="polite"
    >
      <div className="group w-full overflow-hidden rounded-2xl bg-[#14161b]/92 backdrop-blur-md border border-white/18 shadow-2xl animate-modal-rise">
        {/* Top classification hairline */}
        <div className={`h-1.5 w-full ${meta.bgClass}`} aria-hidden="true" />

        <div className="p-4">
          {/* Badge + label + eval score */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <ChessBadge rating={record.rating} size="lg" animate />
              <div className="min-w-0">
                <span
                  className={`font-display text-2xl font-semibold tracking-tight leading-none ${meta.textClass}`}
                >
                  {meta.label}
                </span>
                <div className="mt-1 flex items-center gap-1.5 font-mono tabular-nums text-xs">
                  <span className="font-bold text-stone-100">
                    {formatEval(record.evalScore)}
                  </span>
                  <span
                    className={`font-semibold ${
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
            </div>

            {onDismiss && !standalone && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Hide overlay"
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-white/10 transition-colors cursor-pointer shrink-0 opacity-80 group-hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Detected action */}
          <p className="mt-3 text-xs font-semibold text-stone-200 leading-snug">
            {record.action}
          </p>

          {/* Dynamic advantage bar */}
          <div className="relative mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-zinc-800 border border-white/10">
            <div
              className="absolute inset-y-0 left-0 w-full bg-stone-100 transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] origin-left"
              style={{ transform: `scaleX(${barPct / 100})` }}
            />
            <div
              className="absolute inset-y-0 left-1/2 w-px bg-zinc-500/80"
              aria-hidden="true"
            />
            <div
              className={`absolute inset-y-0 w-0.5 ${meta.bgClass}`}
              style={{ left: `${prevPct}%` }}
              aria-hidden="true"
            />
          </div>

          {/* Punchy 1-2 sentence AI explanation */}
          <p className="mt-2.5 text-xs leading-relaxed text-stone-300">
            {record.explanation}
          </p>

          {/* Best move line */}
          <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-baseline justify-between gap-3 text-[11px]">
            <span className="text-stone-400 shrink-0">Best move</span>
            <span className="font-semibold text-stone-100 text-right truncate">
              {record.bestMove}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
