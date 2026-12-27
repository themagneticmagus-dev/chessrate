import type { AnalysisEvent, MoveRating, SituationAnalysis } from '../types/situation';

export interface MoveRatingMeta {
  label: string;
  symbol: string;
  bgHex: string;
  textHex: string;
  barClass: string;
  textClass: string;
}

export const MOVE_RATING_META: Record<MoveRating, MoveRatingMeta> = {
  brilliant: {
    label: 'Brilliant',
    symbol: '!!',
    bgHex: '#2ca39a',
    textHex: '#0d1f1d',
    barClass: 'bg-[#2ca39a]',
    textClass: 'text-[#5cd1c8]',
  },
  great: {
    label: 'Great',
    symbol: '!',
    bgHex: '#4f83b8',
    textHex: '#f2ede4',
    barClass: 'bg-[#4f83b8]',
    textClass: 'text-[#87b5e6]',
  },
  best: {
    label: 'Best',
    symbol: '★',
    bgHex: '#5cb87f',
    textHex: '#102016',
    barClass: 'bg-[#5cb87f]',
    textClass: 'text-[#7cd09a]',
  },
  inaccuracy: {
    label: 'Inaccuracy',
    symbol: '?!',
    bgHex: '#e0a94b',
    textHex: '#1f1709',
    barClass: 'bg-[#e0a94b]',
    textClass: 'text-[#f0c068]',
  },
  mistake: {
    label: 'Mistake',
    symbol: '?',
    bgHex: '#d97f45',
    textHex: '#1f1108',
    barClass: 'bg-[#d97f45]',
    textClass: 'text-[#f0a06c]',
  },
  blunder: {
    label: 'Blunder',
    symbol: '??',
    bgHex: '#d1574c',
    textHex: '#f9ecea',
    barClass: 'bg-[#d1574c]',
    textClass: 'text-[#eb8a7c]',
  },
  neutral: {
    label: 'Steady',
    symbol: '·',
    bgHex: '#5a534c',
    textHex: '#f2ede4',
    barClass: 'bg-[#847b71]',
    textClass: 'text-[#b4aba0]',
  },
};

export function deriveMoveRating(
  event: Pick<SituationAnalysis | AnalysisEvent, 'moveRating' | 'isUncertain' | 'performanceDelta' | 'isBestDecision' | 'isMistake'>,
): MoveRating {
  if (event.isUncertain) return 'neutral';
  if (event.moveRating && event.moveRating in MOVE_RATING_META) {
    return event.moveRating;
  }
  const d = event.performanceDelta;
  if (d >= 35) return 'brilliant';
  if (d >= 20) return 'great';
  if (event.isBestDecision || d >= 5) return 'best';
  if (d <= -45) return 'blunder';
  if (event.isMistake || d <= -22) return 'mistake';
  if (d < 0) return 'inaccuracy';
  return 'neutral';
}

interface MoveRatingIconProps {
  rating: MoveRating;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
}

const SIZE_CLASSES = {
  sm: 'w-5 h-5 text-[10px]',
  md: 'w-7 h-7 text-xs',
  lg: 'w-9 h-9 text-sm',
} as const;

const STAR_SIZES = {
  sm: 'w-3 h-3',
  md: 'w-3.5 h-3.5',
  lg: 'w-4.5 h-4.5',
} as const;

export function MoveRatingIcon({
  rating,
  size = 'md',
  showLabel = false,
}: MoveRatingIconProps) {
  const meta = MOVE_RATING_META[rating];

  return (
    <span className="inline-flex items-center gap-1.5 shrink-0">
      <span
        className={`inline-flex items-center justify-center rounded-full font-mono font-bold leading-none select-none shadow-sm ${SIZE_CLASSES[size]}`}
        style={{ backgroundColor: meta.bgHex, color: meta.textHex }}
        title={meta.label}
        aria-label={meta.label}
      >
        {rating === 'best' ? (
          <svg
            viewBox="0 0 24 24"
            fill="currentColor"
            className={STAR_SIZES[size]}
            aria-hidden="true"
          >
            <path d="M12 2.2l2.92 6.08 6.68.93-4.86 4.68 1.18 6.63L12 17.34l-5.92 3.18 1.18-6.63-4.86-4.68 6.68-.93L12 2.2z" />
          </svg>
        ) : (
          meta.symbol
        )}
      </span>
      {showLabel && (
        <span className={`text-xs font-semibold ${meta.textClass}`}>
          {meta.label}
        </span>
      )}
    </span>
  );
}
