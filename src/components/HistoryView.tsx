import { useMemo, useState } from 'react';
import { Download, FileText, Trash2 } from 'lucide-react';
import {
  MetricBars,
  RatingCurveChart,
  computeCategoryAverages,
} from './PerformanceCharts';
import { resolveTier } from '../data/profiles';
import type { RatingTierThreshold, SessionRecord } from '../types/situation';

interface HistoryViewProps {
  sessions: SessionRecord[];
  thresholds: RatingTierThreshold[];
  isGeneratingReport: boolean;
  onGenerateReport: (session: SessionRecord) => void;
  onDeleteSession: (id: string) => void;
}

export function HistoryView({
  sessions,
  thresholds,
  isGeneratingReport,
  onGenerateReport,
  onDeleteSession,
}: HistoryViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(sessions[0]?.id ?? null);
  const [compareId, setCompareId] = useState<string>('');

  const selected = useMemo(
    () => sessions.find((s) => s.id === selectedId) ?? sessions[0] ?? null,
    [sessions, selectedId],
  );
  const compared = useMemo(
    () => (compareId ? sessions.find((s) => s.id === compareId) ?? null : null),
    [sessions, compareId],
  );

  const selectedCategories = useMemo(
    () => (selected ? computeCategoryAverages(selected.events) : []),
    [selected],
  );

  const exportSessionJson = (session: SessionRecord) => {
    const blob = new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gamerate-${session.profileId}-${new Date(session.startedAt).toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (sessions.length === 0) {
    return (
      <div className="space-y-8">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#f2ede4] tracking-tight">
            Past sessions
          </h2>
          <p className="mt-1.5 text-sm text-[#b4aba0]">
            Finished runs and written recaps stay right here in your browser.
          </p>
        </div>
        <div className="py-12 border-y border-[#f2ede4]/10 text-center">
          <FileText className="w-7 h-7 text-[#847b71] mx-auto mb-3" strokeWidth={1.5} />
          <h3 className="font-display text-xl font-medium text-[#f2ede4]">
            Nothing saved yet
          </h3>
          <p className="mt-2 text-sm text-[#b4aba0] max-w-md mx-auto leading-relaxed">
            Run a live session and hit <span className="text-[#f2ede4] font-medium">Finish session</span> when you’re done to keep a recap and compare runs later.
          </p>
        </div>
      </div>
    );
  }

  const selectedTier = selected ? resolveTier(selected.endingRating, thresholds) : null;
  const comparedTier = compared ? resolveTier(compared.endingRating, thresholds) : null;

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#f2ede4] tracking-tight">
            Past sessions
          </h2>
          <p className="mt-1.5 text-sm text-[#b4aba0]">
            {sessions.length} saved {sessions.length === 1 ? 'run' : 'runs'} · Stored on this device
          </p>
        </div>

        {sessions.length >= 2 && selected && (
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="compare-select" className="text-[#847b71] whitespace-nowrap">
              Compare with
            </label>
            <select
              id="compare-select"
              value={compareId}
              onChange={(e) => setCompareId(e.target.value)}
              className="rounded-lg bg-[#1c1a18] border border-[#f2ede4]/12 px-3 py-2 text-xs text-[#f2ede4] focus:outline-none focus:border-[#e5a23a]/60"
            >
              <option value="">None</option>
              {sessions
                .filter((s) => s.id !== selected.id)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {new Date(s.startedAt).toLocaleDateString()} · {s.profileName} ({s.endingRating})
                  </option>
                ))}
            </select>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Session list — flat hairline dividers */}
        <div className="lg:col-span-4 border-t border-[#f2ede4]/10 divide-y divide-[#f2ede4]/10">
          {sessions.map((s) => {
            const tier = resolveTier(s.endingRating, thresholds);
            const active = selected?.id === s.id;
            const delta = s.endingRating - s.startingRating;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedId(s.id)}
                className={`w-full text-left px-3 py-4 transition-colors cursor-pointer ${
                  active ? 'bg-[#1c1a18]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className={`text-sm font-medium truncate ${active ? 'text-[#e5a23a]' : 'text-[#f2ede4]'}`}>
                    {s.profileName}
                  </span>
                  <span className="font-mono text-sm font-medium tabular-nums text-[#f2ede4] shrink-0">
                    {s.endingRating}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#847b71]">
                  <span className="truncate">
                    {new Date(s.startedAt).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    <span className="mx-1" aria-hidden="true">·</span>
                    {s.events.length} {s.events.length === 1 ? 'rating' : 'ratings'}
                  </span>
                  <span className={`font-mono tabular-nums shrink-0 ${tier.colorClass}`}>
                    {tier.label} ({delta >= 0 ? '+' : ''}
                    {delta})
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Report Detail — open editorial hierarchy */}
        {selected && selectedTier && (
          <div className="lg:col-span-8 space-y-10">
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#f2ede4]/10">
                <div>
                  <p className="text-xs text-[#847b71]">
                    {new Date(selected.startedAt).toLocaleString()}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {selected.detectedApps.join(', ') || selected.profileName}
                  </p>
                  <div className="mt-1.5 flex items-baseline gap-3">
                    <h3 className="font-mono text-3xl font-medium tabular-nums text-[#f2ede4]">
                      {selected.endingRating}
                    </h3>
                    <span className={`text-sm font-medium ${selectedTier.colorClass}`}>
                      {selectedTier.label}
                    </span>
                    <span className="text-xs text-[#847b71] font-mono tabular-nums">
                      avg {selected.averageScore}/100
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isGeneratingReport}
                    onClick={() => onGenerateReport(selected)}
                    className="px-3.5 py-2 rounded-lg bg-[#e5a23a] hover:bg-[#edb252] text-[#181410] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {isGeneratingReport
                      ? 'Writing recap...'
                      : selected.report
                        ? 'Rewrite recap'
                        : 'Write recap'}
                  </button>
                  <button
                    type="button"
                    onClick={() => exportSessionJson(selected)}
                    title="Download JSON"
                    className="p-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-[#f2ede4]/12 text-[#b4aba0] hover:text-[#f2ede4] cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSession(selected.id)}
                    title="Delete session"
                    className="p-2 rounded-lg bg-white/[0.05] hover:bg-[#d96b5c]/20 border border-[#f2ede4]/12 text-[#b4aba0] hover:text-[#eb8a7c] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Side-by-side Comparison Strip */}
              {compared && comparedTier && (
                <div className="grid grid-cols-3 gap-6 py-4 border-b border-[#e5a23a]/30 text-xs">
                  <div>
                    <p className="text-[#847b71]">Rating change</p>
                    <p
                      className={`mt-1 font-mono text-xl font-medium tabular-nums ${
                        selected.endingRating >= compared.endingRating
                          ? 'text-[#7cd09a]'
                          : 'text-[#eb8a7c]'
                      }`}
                    >
                      {selected.endingRating >= compared.endingRating ? '+' : ''}
                      {selected.endingRating - compared.endingRating}
                    </p>
                    <p className="text-[#847b71] mt-0.5">
                      vs {compared.endingRating} ({comparedTier.label})
                    </p>
                  </div>
                  <div>
                    <p className="text-[#847b71]">Score change</p>
                    <p
                      className={`mt-1 font-mono text-xl font-medium tabular-nums ${
                        selected.averageScore >= compared.averageScore
                          ? 'text-[#7cd09a]'
                          : 'text-[#eb8a7c]'
                      }`}
                    >
                      {selected.averageScore >= compared.averageScore ? '+' : ''}
                      {selected.averageScore - compared.averageScore}
                    </p>
                    <p className="text-[#847b71] mt-0.5">vs {compared.averageScore}/100</p>
                  </div>
                  <div>
                    <p className="text-[#847b71]">Mistakes</p>
                    {(() => {
                      const mNow = selected.events.filter((e) => e.isMistake).length;
                      const mPrev = compared.events.filter((e) => e.isMistake).length;
                      const diff = mNow - mPrev;
                      return (
                        <>
                          <p
                            className={`mt-1 font-mono text-xl font-medium tabular-nums ${
                              diff <= 0 ? 'text-[#7cd09a]' : 'text-[#eb8a7c]'
                            }`}
                          >
                            {diff > 0 ? `+${diff}` : diff}
                          </p>
                          <p className="text-[#847b71] mt-0.5">
                            {mNow} vs {mPrev}
                          </p>
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* Post-Session Recap — clean open prose columns, no nested boxes */}
              {selected.report ? (
                <div className="space-y-6">
                  <p className="text-base text-[#ece6dc] leading-relaxed max-w-2xl">
                    {selected.report.summary}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 text-sm border-t border-[#f2ede4]/10 pt-5">
                    <div>
                      <p className="text-xs font-medium text-[#7cd09a]">Best moment</p>
                      <p className="mt-1 text-[#d4ccc2] leading-relaxed">{selected.report.bestMoment}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[#eb8a7c]">Toughest moment</p>
                      <p className="mt-1 text-[#d4ccc2] leading-relaxed">{selected.report.worstMoment}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[#e5a23a]">Best call</p>
                      <p className="mt-1 text-[#d4ccc2] leading-relaxed">{selected.report.bestDecision}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[#f0c068]">Biggest slip</p>
                      <p className="mt-1 text-[#d4ccc2] leading-relaxed">{selected.report.biggestMistake}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[#7cd09a]">Strongest skill</p>
                      <p className="mt-1 text-[#f2ede4] font-medium">{selected.report.strongestCategory}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[#eb8a7c]">Needs the most work</p>
                      <p className="mt-1 text-[#f2ede4] font-medium">{selected.report.weakestCategory}</p>
                    </div>
                  </div>
                  <div className="pt-4 border-t border-[#f2ede4]/10 text-sm">
                    <p className="text-xs font-medium text-[#847b71]">Standout play</p>
                    <p className="mt-1 text-[#d4ccc2] leading-relaxed max-w-2xl">
                      {selected.report.mostImpressiveAction}
                    </p>
                  </div>
                  {selected.report.recommendations.length > 0 && (
                    <div className="pt-4 border-t border-[#f2ede4]/10">
                      <h4 className="text-xs font-medium text-[#847b71] mb-2.5">
                        What to try next time
                      </h4>
                      <ul className="space-y-2 text-sm text-[#d4ccc2] list-disc list-inside">
                        {selected.report.recommendations.map((rec, i) => (
                          <li key={i} className="leading-relaxed">
                            {rec}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-[#847b71]">
                  Hit <span className="text-[#f2ede4] font-medium">Write recap</span> to turn this session into a short summary with highlights and a few things to work on.
                </p>
              )}
            </div>

            <div className="pt-8 border-t border-[#f2ede4]/10">
              <h4 className="font-display text-lg font-medium text-[#f2ede4] mb-4">
                Rating over time
              </h4>
              <RatingCurveChart
                events={selected.events}
                startingRating={selected.startingRating}
                thresholds={thresholds}
                height={190}
              />
            </div>

            <div className="pt-8 border-t border-[#f2ede4]/10">
              <h4 className="font-display text-lg font-medium text-[#f2ede4] mb-4">
                By skill
              </h4>
              <MetricBars categories={selectedCategories} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
