import { useMemo } from 'react';
import {
  MetricBars,
  RatingCurveChart,
  computeCategoryAverages,
} from './PerformanceCharts';
import { MoveRatingIcon, deriveMoveRating } from './MoveRatingIcon';
import { resolveTier } from '../data/profiles';
import type { AnalysisEvent, MoveRating, RatingTierThreshold } from '../types/situation';

interface StatisticsViewProps {
  events: AnalysisEvent[];
  startingRating: number;
  currentRating: number;
  thresholds: RatingTierThreshold[];
  activeProfileName: string;
}

export function StatisticsView({
  events,
  startingRating,
  currentRating,
  thresholds,
  activeProfileName,
}: StatisticsViewProps) {
  const tier = resolveTier(currentRating, thresholds);
  const categories = useMemo(() => computeCategoryAverages(events), [events]);

  const avgScore = useMemo(() => {
    if (events.length === 0) return null;
    const sum = events.reduce((acc, e) => acc + e.overallScore, 0);
    return Math.round(sum / events.length);
  }, [events]);

  const mistakes = useMemo(() => events.filter((e) => e.isMistake), [events]);
  const bestDecisions = useMemo(() => events.filter((e) => e.isBestDecision), [events]);
  const improvementAreas = useMemo(
    () =>
      categories
        .filter((c) => c.average < 68)
        .slice(-3)
        .reverse(),
    [categories],
  );

  const badgeCounts = useMemo(() => {
    const counts: Record<MoveRating, number> = {
      brilliant: 0,
      great: 0,
      best: 0,
      inaccuracy: 0,
      mistake: 0,
      blunder: 0,
      neutral: 0,
    };
    for (const ev of events) {
      counts[deriveMoveRating(ev)] += 1;
    }
    return counts;
  }, [events]);

  const deltaFromStart = currentRating - startingRating;

  return (
    <div className="space-y-12">
      <div>
        <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#f2ede4] tracking-tight">
          Your stats
        </h2>
        <p className="mt-1.5 text-sm text-[#b4aba0]">
          {activeProfileName}
          <span className="mx-1.5 text-[#847b71]" aria-hidden="true">·</span>
          {events.length} {events.length === 1 ? 'moment checked' : 'moments checked'}
        </p>
      </div>

      {/* Open hairline-ruled summary strip (no floating boxes) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 py-6 border-y border-[#f2ede4]/10">
        <div>
          <p className="text-xs text-[#847b71]">Rating</p>
          <p className="mt-1 font-mono text-3xl font-medium tabular-nums text-[#f2ede4]">
            {currentRating}
          </p>
          <p className={`mt-1 text-xs font-medium ${tier.colorClass}`}>
            {tier.label}
            <span className="text-[#847b71] ml-1.5 font-mono tabular-nums">
              ({deltaFromStart >= 0 ? '+' : ''}
              {deltaFromStart})
            </span>
          </p>
        </div>

        <div>
          <p className="text-xs text-[#847b71]">Avg score</p>
          <p className="mt-1 font-mono text-3xl font-medium tabular-nums text-[#f2ede4]">
            {avgScore !== null ? avgScore : '—'}
          </p>
          <p className="mt-1 text-xs text-[#847b71]">Out of 100</p>
        </div>

        <div>
          <p className="text-xs text-[#847b71]">Good calls</p>
          <p className="mt-1 font-mono text-3xl font-medium tabular-nums text-[#7cd09a]">
            {bestDecisions.length}
          </p>
          <p className="mt-1 text-xs text-[#847b71]">Plays that worked well</p>
        </div>

        <div>
          <p className="text-xs text-[#847b71]">Mistakes</p>
          <p className="mt-1 font-mono text-3xl font-medium tabular-nums text-[#eb8a7c]">
            {mistakes.length}
          </p>
          <p className="mt-1 text-xs text-[#847b71]">Slips worth fixing</p>
        </div>
      </div>

      {/* Move-rating badge tally */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 py-1">
        {(['brilliant', 'great', 'best', 'inaccuracy', 'mistake', 'blunder'] as MoveRating[]).map((key) => (
          <div key={key} className="inline-flex items-center gap-2 text-xs text-[#b4aba0]">
            <MoveRatingIcon rating={key} size="sm" showLabel />
            <span className="font-mono text-[#f2ede4] tabular-nums">{badgeCounts[key]}</span>
          </div>
        ))}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-10 items-start">
        <div className="lg:col-span-3 space-y-4">
          <div>
            <h3 className="font-display text-xl font-medium text-[#f2ede4]">
              Rating over time
            </h3>
            <p className="text-xs text-[#847b71] mt-0.5">
              Hover any dot to see what happened and how much your rating moved.
            </p>
          </div>
          <RatingCurveChart
            events={events}
            startingRating={startingRating}
            thresholds={thresholds}
          />
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div>
            <h3 className="font-display text-xl font-medium text-[#f2ede4]">
              By skill
            </h3>
            <p className="text-xs text-[#847b71] mt-0.5">
              Only tracks skills that actually apply to what you’re doing.
            </p>
          </div>
          <MetricBars categories={categories} />
        </div>
      </div>

      {/* Highlights row — open 3-column layout separated by whitespace and top rule */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 pt-8 border-t border-[#f2ede4]/10">
        <div>
          <h3 className="font-display text-lg font-medium text-[#7cd09a]">
            What went well
          </h3>
          {bestDecisions.length === 0 ? (
            <p className="mt-3 text-sm text-[#847b71] leading-relaxed">
              Your best calls will show up here as the session goes on.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[#f2ede4]/8">
              {bestDecisions.slice(-5).reverse().map((ev) => (
                <li key={ev.id} className="py-3.5 first:pt-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <MoveRatingIcon rating={deriveMoveRating(ev)} size="sm" />
                      <span className="text-sm font-medium text-[#f2ede4] truncate">{ev.feedbackTitle}</span>
                    </span>
                    <span className="font-mono text-xs text-[#7cd09a] tabular-nums shrink-0">
                      +{ev.performanceDelta}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#b4aba0] leading-relaxed">{ev.feedbackMessage}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="font-display text-lg font-medium text-[#eb8a7c]">
            What cost you
          </h3>
          {mistakes.length === 0 ? (
            <p className="mt-3 text-sm text-[#847b71] leading-relaxed">
              No big mistakes spotted yet this session.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[#f2ede4]/8">
              {mistakes.slice(-5).reverse().map((ev) => (
                <li key={ev.id} className="py-3.5 first:pt-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <MoveRatingIcon rating={deriveMoveRating(ev)} size="sm" />
                      <span className="text-sm font-medium text-[#f2ede4] truncate">{ev.feedbackTitle}</span>
                    </span>
                    <span className="font-mono text-xs text-[#eb8a7c] tabular-nums shrink-0">
                      {ev.performanceDelta}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#b4aba0] leading-relaxed">{ev.feedbackMessage}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="font-display text-lg font-medium text-[#f0c068]">
            Worth practicing
          </h3>
          {improvementAreas.length === 0 ? (
            <p className="mt-3 text-sm text-[#847b71] leading-relaxed">
              Keep going — anything averaging under 68/100 lands here.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[#f2ede4]/8">
              {improvementAreas.map((area) => (
                <li key={area.key} className="py-3.5 first:pt-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-[#f2ede4]">{area.label}</span>
                    <span className="font-mono text-xs text-[#f0c068] tabular-nums">
                      {area.average}/100
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#b4aba0]">
                    Averaged across {area.count} {area.count === 1 ? 'rating' : 'ratings'}.
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
