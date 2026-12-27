import { RATING_META } from '../types/evaluator';
import type { MoveRating } from '../types/evaluator';

interface ChessBadgeProps {
  rating: MoveRating;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showLabel?: boolean;
  animate?: boolean;
  className?: string;
}

const SIZE_STYLES = {
  xs: { circle: 'w-6 h-6 text-[10px] rounded-md', label: 'text-xs' },
  sm: { circle: 'w-7 h-7 text-[11px] rounded-lg', label: 'text-xs' },
  md: { circle: 'w-9 h-9 text-sm rounded-lg', label: 'text-sm' },
  lg: { circle: 'w-12 h-12 text-lg rounded-xl', label: 'text-base' },
  xl: { circle: 'w-16 h-16 text-2xl rounded-2xl', label: 'text-xl' },
} as const;

export function ChessBadge({
  rating,
  size = 'md',
  showLabel = false,
  animate = false,
  className = '',
}: ChessBadgeProps) {
  const meta = RATING_META[rating];
  const sizing = SIZE_STYLES[size];

  return (
    <span
      className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}
      title={`${meta.label} (${meta.symbol}) — ${meta.description}`}
    >
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center font-mono font-bold tracking-tight select-none shrink-0 shadow-sm ${meta.bgClass} ${meta.glyphColor} ${sizing.circle} ${
          animate ? 'animate-badge-pop' : ''
        }`}
      >
        {meta.symbol}
      </span>
      {showLabel && (
        <span className={`font-semibold whitespace-nowrap ${meta.textClass} ${sizing.label}`}>
          {meta.label}
        </span>
      )}
    </span>
  );
}
