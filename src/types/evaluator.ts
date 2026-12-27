export type MoveRating =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export type OverlayCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export interface RatingMeta {
  id: MoveRating;
  label: string;
  symbol: string;
  description: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  softBgClass: string;
  hex: string;
  glyphColor: string;
}

export const RATING_ORDER: MoveRating[] = [
  'brilliant',
  'great',
  'best',
  'inaccuracy',
  'mistake',
  'blunder',
];

export const RATING_META: Record<MoveRating, RatingMeta> = {
  brilliant: {
    id: 'brilliant',
    label: 'Brilliant',
    symbol: '!!',
    description: 'A clever, non-obvious sacrifice or high-reward play.',
    bgClass: 'bg-teal-500',
    textClass: 'text-teal-400',
    borderClass: 'border-teal-500/40',
    softBgClass: 'bg-teal-500/12',
    hex: '#14b8a6',
    glyphColor: 'text-slate-950',
  },
  great: {
    id: 'great',
    label: 'Great',
    symbol: '!',
    description: 'The single best decision in a tough spot.',
    bgClass: 'bg-blue-500',
    textClass: 'text-blue-400',
    borderClass: 'border-blue-500/40',
    softBgClass: 'bg-blue-500/12',
    hex: '#3b82f6',
    glyphColor: 'text-white',
  },
  best: {
    id: 'best',
    label: 'Best',
    symbol: '★',
    description: 'The optimal, textbook choice.',
    bgClass: 'bg-emerald-500',
    textClass: 'text-emerald-400',
    borderClass: 'border-emerald-500/40',
    softBgClass: 'bg-emerald-500/12',
    hex: '#22c55e',
    glyphColor: 'text-slate-950',
  },
  inaccuracy: {
    id: 'inaccuracy',
    label: 'Inaccuracy',
    symbol: '?!',
    description: 'Suboptimal and misses a stronger opportunity.',
    bgClass: 'bg-yellow-400',
    textClass: 'text-yellow-300',
    borderClass: 'border-yellow-400/40',
    softBgClass: 'bg-yellow-400/12',
    hex: '#facc15',
    glyphColor: 'text-slate-950',
  },
  mistake: {
    id: 'mistake',
    label: 'Mistake',
    symbol: '?',
    description: 'A clear error that hurts your position.',
    bgClass: 'bg-orange-500',
    textClass: 'text-orange-400',
    borderClass: 'border-orange-500/40',
    softBgClass: 'bg-orange-500/12',
    hex: '#f97316',
    glyphColor: 'text-slate-950',
  },
  blunder: {
    id: 'blunder',
    label: 'Blunder',
    symbol: '??',
    description: 'A catastrophic error that ruins your advantage.',
    bgClass: 'bg-red-500',
    textClass: 'text-red-400',
    borderClass: 'border-red-500/40',
    softBgClass: 'bg-red-500/12',
    hex: '#ef4444',
    glyphColor: 'text-white',
  },
};

export interface MoveEvaluation {
  action: string; // concise summary of what happened on screen
  rating: MoveRating;
  evalScore: number; // -10.0 to +10.0
  evalDelta: number; // change from previousEval
  explanation: string; // punchy 1-2 sentences
  bestMove: string; // concise optimal alternative
}

export interface MoveRecord extends MoveEvaluation {
  id: string;
  moveNumber: number;
  previousEval: number;
  timestamp: number;
  goal?: string;
}

export interface EvaluateRequestPayload {
  imageBase64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  goal?: string;
  previousEval: number;
  history?: Array<{ action: string; rating: MoveRating; evalScore: number }>;
}
