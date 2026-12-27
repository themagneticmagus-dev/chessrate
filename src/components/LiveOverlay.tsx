import { HelpCircle, X } from 'lucide-react';
import { MOVE_RATING_META, MoveRatingIcon, deriveMoveRating } from './MoveRatingIcon';
import { resolveTier } from '../data/profiles';
import type {
  AnalysisEvent,
  OverlayCorner,
  RatingTierThreshold,
} from '../types/situation';

interface LiveOverlayProps {
  event: AnalysisEvent | null;
  currentRating: number;
  thresholds: RatingTierThreshold[];
  isAnalyzing: boolean;
  isPaused?: boolean;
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

export function LiveOverlay({
  event,
  currentRating,
  thresholds,
  isAnalyzing,
  isPaused = false,
  corner = 'top-right',
  standalone = false,
  onDismiss,
}: LiveOverlayProps) {
  const tier = resolveTier(currentRating, thresholds);
  const positionClass = standalone
    ? 'w-full h-full flex items-center justify-center p-2 bg-[#141312]'
    : `absolute z-20 ${CORNER_CLASSES[corner]} w-[min(340px,calc(100%-2rem))] pointer-events-auto`;

  if (isAnalyzing) {
    return (
      <div className={positionClass} role="status" aria-live="polite">
        <div className="w-full rounded-lg bg-[#141312]/94 backdrop-blur-md border border-[#f2ede4]/16 shadow-2xl px-4 py-3.5 animate-modal-rise">
          <div className="flex items-center gap-3.5">
            <div className="flex items-end gap-1 h-6 shrink-0" aria-hidden="true">
              <span className="w-1 h-full rounded-xs bg-[#e5a23a] animate-bar-wave" style={{ animationDelay: '0ms' }} />
              <span className="w-1 h-full rounded-xs bg-[#f0c068] animate-bar-wave" style={{ animationDelay: '140ms' }} />
              <span className="w-1 h-full rounded-xs bg-[#7cd09a] animate-bar-wave" style={{ animationDelay: '280ms' }} />
              <span className="w-1 h-full rounded-xs bg-[#e5a23a]/75 animate-bar-wave" style={{ animationDelay: '420ms' }} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-base font-medium text-[#f2ede4] leading-tight">
                Taking a look...
              </p>
              <p className="text-xs text-[#b4aba0] mt-0.5 truncate">
                Checking what’s on screen right now
              </p>
            </div>
          </div>
          <div className="relative mt-3 h-0.5 w-full overflow-hidden rounded-full bg-[#f2ede4]/10" aria-hidden="true">
            <div className="h-full w-2/5 rounded-full bg-[#e5a23a]/85 animate-scan-shift" />
          </div>
        </div>
      </div>
    );
  }

  if (!event) {
    if (!standalone) return null;
    return (
      <div className={positionClass}>
        <div className="w-full rounded-lg bg-[#1c1a18] border border-[#f2ede4]/12 p-5 text-center">
          <p className="font-display text-lg font-medium text-[#f2ede4]">
            {isPaused ? 'Paused' : 'Waiting for your screen'}
          </p>
          <p className="mt-1 text-xs text-[#b4aba0] font-mono tabular-nums">
            {currentRating} · {tier.label}
          </p>
        </div>
      </div>
    );
  }

  const moveRating = deriveMoveRating(event);
  const meta = MOVE_RATING_META[moveRating];
  const deltaText =
    event.performanceDelta === 0
      ? '0'
      : `${event.performanceDelta > 0 ? '+' : ''}${event.performanceDelta}`;

  return (
    <div key={event.id} className={positionClass} role="status" aria-live="polite">
      <div className="w-full overflow-hidden rounded-lg bg-[#141312]/94 backdrop-blur-md border border-[#f2ede4]/16 shadow-2xl animate-modal-rise">
        <div className={`h-0.5 w-full ${meta.barClass}`} aria-hidden="true" />
        <div className="p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {!event.isUncertain && <MoveRatingIcon rating={moveRating} size="lg" />}
              <div className="min-w-0">
                <div className="flex items-baseline gap-2 tabular-nums">
                  <span className="font-mono text-2xl font-semibold text-[#f2ede4] leading-none">
                    {event.rating}
                  </span>
                  <span className={`text-xs font-medium ${tier.colorClass}`}>
                    {tier.label}
                  </span>
                  <span
                    className={`font-mono text-xs font-medium ${
                      event.performanceDelta > 0
                        ? 'text-[#7cd09a]'
                        : event.performanceDelta < 0
                          ? 'text-[#eb8a7c]'
                          : 'text-[#847b71]'
                    }`}
                  >
                    {deltaText}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#847b71] truncate">
                  {event.detectedApp}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{event.confidence}% sure</span>
                  {isPaused && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="text-[#f0c068]">Paused</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {onDismiss && !standalone && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Hide note"
                className="p-1 rounded-md text-[#847b71] hover:text-[#f2ede4] hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {event.isUncertain ? (
            <div className="flex items-start gap-2 text-xs text-[#d4ccc2] pt-1 border-t border-[#f2ede4]/10">
              <HelpCircle className="w-3.5 h-3.5 text-[#f0c068] shrink-0 mt-0.5" />
              <span>
                Hard to tell: {event.uncertaintyReason || 'the screen looks blurry or mid-transition.'}
              </span>
            </div>
          ) : (
            <>
              <p className={`text-xs font-semibold leading-snug ${meta.textClass}`}>
                {meta.label} · {event.feedbackTitle}
              </p>
              <p className="text-xs leading-relaxed text-[#ece6dc]">
                {event.feedbackMessage}
              </p>
              {event.improvementTip && (
                <p className="pt-2 border-t border-[#f2ede4]/10 text-[11px] text-[#b4aba0] leading-snug">
                  <span className="text-[#847b71] mr-1.5">Next:</span>
                  <span className="text-[#f2ede4]">{event.improvementTip}</span>
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
