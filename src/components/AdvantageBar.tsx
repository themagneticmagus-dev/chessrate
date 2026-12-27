import { useMemo } from 'react';

export function formatEval(score: number): string {
  const abs = Math.abs(score);
  if (abs < 0.05) return '0.0';
  return `${score > 0 ? '+' : '-'}${abs.toFixed(1)}`;
}

export function evalToPercent(score: number): number {
  // Smooth sigmoid-like mapping so ±3 feels substantial and ±10 saturates cleanly at 96%/4%
  const clamped = Math.max(-10, Math.min(10, score));
  const scaled = 50 + Math.tanh(clamped / 4.2) * 46;
  return Math.max(4, Math.min(96, scaled));
}

interface AdvantageBarProps {
  score: number;
  lastDelta?: number | null;
  orientation?: 'vertical' | 'horizontal';
  heightClass?: string;
}

export function AdvantageBar({
  score,
  lastDelta = null,
  orientation = 'vertical',
  heightClass = 'h-[440px]',
}: AdvantageBarProps) {
  const fillPercent = useMemo(() => evalToPercent(score), [score]);
  const userLeads = score >= 0;
  const formatted = formatEval(score);

  if (orientation === 'horizontal') {
    return (
      <div className="w-full space-y-2">
        <div className="flex items-baseline justify-between gap-4">
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-lg font-bold tabular-nums text-stone-100">
              {formatted}
            </span>
            <span className="text-xs text-stone-400">
              {Math.abs(score) < 0.05
                ? 'Balanced position'
                : userLeads
                  ? 'You hold the edge'
                  : 'Pressure on your position'}
            </span>
          </div>
          {lastDelta !== null && Math.abs(lastDelta) >= 0.05 && (
            <span
              className={`font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                lastDelta > 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {lastDelta > 0 ? '+' : ''}
              {lastDelta.toFixed(1)} last move
            </span>
          )}
        </div>
        <div
          className="relative h-4 w-full overflow-hidden rounded-full bg-zinc-800 border border-white/10"
          role="meter"
          aria-label="Advantage bar"
          aria-valuemin={-10}
          aria-valuemax={10}
          aria-valuenow={score}
        >
          <div
            className="absolute inset-y-0 left-0 bg-stone-100 transition-transform duration-700 ease-out origin-left"
            style={{ width: '100%', transform: `scaleX(${fillPercent / 100})` }}
          />
          <div className="absolute inset-y-0 left-1/2 w-px bg-zinc-500/80" aria-hidden="true" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 shrink-0">
      <span
        className={`font-mono text-sm font-bold tabular-nums whitespace-nowrap ${
          Math.abs(score) < 0.05
            ? 'text-stone-300'
            : userLeads
              ? 'text-stone-100'
              : 'text-red-400'
        }`}
      >
        {formatted}
      </span>

      <div
        className={`relative w-9 ${heightClass} overflow-hidden rounded-xl bg-zinc-800 border border-white/12 shadow-inner`}
        role="meter"
        aria-label="Advantage evaluation bar"
        aria-valuemin={-10}
        aria-valuemax={10}
        aria-valuenow={score}
      >
        {/* Ivory advantage fill rising from bottom using GPU transform */}
        <div
          className="absolute inset-x-0 bottom-0 h-full bg-stone-100 transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] origin-bottom"
          style={{ transform: `scaleY(${fillPercent / 100})` }}
        />

        {/* Center equilibrium hairline */}
        <div
          className="absolute inset-x-0 top-1/2 h-px bg-zinc-500/70 pointer-events-none"
          aria-hidden="true"
        />

        {/* Subtle tick marks */}
        {[25, 75].map((pct) => (
          <div
            key={pct}
            className="absolute right-0 w-2 h-px bg-zinc-500/45 pointer-events-none"
            style={{ top: `${pct}%` }}
            aria-hidden="true"
          />
        ))}
      </div>

      <span className="text-[11px] font-medium text-stone-400 whitespace-nowrap">
        {lastDelta !== null && Math.abs(lastDelta) >= 0.05 ? (
          <span
            className={`font-mono tabular-nums font-semibold ${
              lastDelta > 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {lastDelta > 0 ? '+' : ''}
            {lastDelta.toFixed(1)}
          </span>
        ) : (
          'Eval'
        )}
      </span>
    </div>
  );
}
