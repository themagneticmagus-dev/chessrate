import { useMemo, useState } from 'react';
import { MOVE_RATING_META, MoveRatingIcon, deriveMoveRating } from './MoveRatingIcon';
import type { AnalysisEvent, MoveRating, RatingTierThreshold } from '../types/situation';
import { resolveTier } from '../data/profiles';

interface RatingCurveChartProps {
  events: AnalysisEvent[];
  startingRating: number;
  thresholds: RatingTierThreshold[];
  height?: number;
}

export function RatingCurveChart({
  events,
  startingRating,
  thresholds,
  height = 220,
}: RatingCurveChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const points = useMemo(() => {
    const startPoint: {
      label: string;
      rating: number;
      title: string;
      delta: number;
      moveRating: MoveRating | null;
    } = {
      label: 'Start',
      rating: startingRating,
      title: 'Session baseline',
      delta: 0,
      moveRating: null,
    };
    const rest = events.map((e, i) => ({
      label: `#${i + 1}`,
      rating: e.rating,
      title: e.feedbackTitle,
      delta: e.performanceDelta,
      moveRating: deriveMoveRating(e),
    }));
    return [startPoint, ...rest];
  }, [events, startingRating]);

  const width = 680;
  const padL = 48;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const { minY, maxY } = useMemo(() => {
    const vals = points.map((p) => p.rating);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const span = Math.max(160, hi - lo);
    return {
      minY: Math.max(0, Math.floor((lo - span * 0.2) / 50) * 50),
      maxY: Math.ceil((hi + span * 0.2) / 50) * 50,
    };
  }, [points]);

  const xOf = (idx: number) =>
    points.length <= 1 ? padL + innerW / 2 : padL + (idx / (points.length - 1)) * innerW;
  const yOf = (val: number) =>
    padT + innerH - ((val - minY) / Math.max(1, maxY - minY)) * innerH;

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.rating).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${xOf(points.length - 1).toFixed(1)} ${(padT + innerH).toFixed(1)} L ${xOf(0).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

  const yTicks = [minY, Math.round((minY + maxY) / 2), maxY];
  const hovered = hoverIdx !== null ? points[hoverIdx] : null;
  const hoveredTier = hovered ? resolveTier(hovered.rating, thresholds) : null;

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible select-none"
        role="img"
        aria-label="Performance rating progression chart"
      >
        <defs>
          <linearGradient id="siqAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e5a23a" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#e5a23a" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines */}
        {yTicks.map((tick) => {
          const y = yOf(tick);
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="rgba(242,237,228,0.08)"
                strokeDasharray="3 4"
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                fill="#847b71"
                fontSize="11"
                fontFamily="IBM Plex Mono, monospace"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Area + Line */}
        {points.length > 1 && <path d={areaPath} fill="url(#siqAreaGrad)" />}
        <path
          d={linePath}
          fill="none"
          stroke="#e5a23a"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Data dots + hit targets */}
        {points.map((p, idx) => {
          const cx = xOf(idx);
          const cy = yOf(p.rating);
          const isActive = hoverIdx === idx;
          const dotColor =
            idx === 0 || !p.moveRating
              ? '#a89f94'
              : MOVE_RATING_META[p.moveRating].bgHex;

          return (
            <g
              key={idx}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              <circle cx={cx} cy={cy} r={12} fill="transparent" />
              <circle
                cx={cx}
                cy={cy}
                r={isActive ? 5.5 : 3.5}
                fill={dotColor}
                stroke="#141312"
                strokeWidth="2"
              />
              {(idx === 0 || idx === points.length - 1 || points.length <= 10) && (
                <text
                  x={cx}
                  y={height - 8}
                  textAnchor="middle"
                  fill="#847b71"
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {p.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {hovered && hoveredTier && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#f2ede4]/10 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {hovered.moveRating && <MoveRatingIcon rating={hovered.moveRating} size="sm" />}
            <span className="font-mono text-[#847b71]">{hovered.label}</span>
            <span className="font-medium text-[#f2ede4] truncate">{hovered.title}</span>
          </div>
          <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
            <span className={`font-medium ${hoveredTier.colorClass}`}>
              {hovered.rating} · {hoveredTier.label}
            </span>
            {hovered.delta !== 0 && (
              <span className={hovered.delta > 0 ? 'text-[#7cd09a]' : 'text-[#eb8a7c]'}>
                ({hovered.delta > 0 ? '+' : ''}
                {hovered.delta})
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface CategoryAverage {
  key: string;
  label: string;
  average: number;
  count: number;
}

export function MetricBars({ categories }: { categories: CategoryAverage[] }) {
  if (categories.length === 0) {
    return (
      <p className="text-sm text-[#847b71] py-4">
        Check at least one screen frame to see scores by skill here.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {categories.map((cat) => {
        const tone =
          cat.average >= 78
            ? 'bg-[#68be88]'
            : cat.average >= 58
              ? 'bg-[#e5a23a]'
              : cat.average >= 40
                ? 'bg-[#d4964f]'
                : 'bg-[#d96b5c]';

        return (
          <div key={cat.key} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm text-[#f2ede4] truncate">
                {cat.label}
              </span>
              <span className="font-mono text-xs tabular-nums text-[#d4ccc2] shrink-0">
                {cat.average}/100
                <span className="text-[#847b71] ml-1.5">({cat.count})</span>
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#f2ede4]/[0.08] overflow-hidden">
              <div
                className={`h-full rounded-full ${tone} transition-transform duration-500 ease-out origin-left`}
                style={{ width: '100%', transform: `scaleX(${Math.max(0.02, cat.average / 100)})` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function computeCategoryAverages(events: AnalysisEvent[]): CategoryAverage[] {
  const buckets = new Map<string, { label: string; sum: number; count: number }>();
  for (const ev of events) {
    for (const m of ev.metrics) {
      const existing = buckets.get(m.key);
      if (existing) {
        existing.sum += m.score;
        existing.count += 1;
      } else {
        buckets.set(m.key, { label: m.label, sum: m.score, count: 1 });
      }
    }
  }
  return Array.from(buckets.entries())
    .map(([key, b]) => ({
      key,
      label: b.label,
      average: Math.round(b.sum / b.count),
      count: b.count,
    }))
    .sort((a, b) => b.average - a.average);
}
