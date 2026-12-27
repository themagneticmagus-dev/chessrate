import { useMemo, useState } from 'react';
import { RATING_META, RATING_ORDER } from '../types/evaluator';
import type { MoveRating, MoveRecord } from '../types/evaluator';
import { ChessBadge } from './ChessBadge';
import { formatEval } from './AdvantageBar';

type HistoryFilter = 'all' | 'strong' | 'weak';

interface HistoryLedgerProps {
  records: MoveRecord[];
  onSelectRecord: (record: MoveRecord) => void;
}

const STRONG_SET = new Set<MoveRating>(['brilliant', 'great', 'best']);

export function HistoryLedger({ records, onSelectRecord }: HistoryLedgerProps) {
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const counts = useMemo(() => {
    const map: Record<MoveRating, number> = {
      brilliant: 0,
      great: 0,
      best: 0,
      inaccuracy: 0,
      mistake: 0,
      blunder: 0,
    };
    for (const r of records) {
      map[r.rating] += 1;
    }
    return map;
  }, [records]);

  const filtered = useMemo(() => {
    const newestFirst = [...records].reverse();
    if (filter === 'strong') return newestFirst.filter((r) => STRONG_SET.has(r.rating));
    if (filter === 'weak') return newestFirst.filter((r) => !STRONG_SET.has(r.rating));
    return newestFirst;
  }, [records, filter]);

  return (
    <div className="space-y-12">
      {/* Move History Ledger */}
      <section id="history" className="scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-white/10">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-stone-100">
              Move Ledger
            </h2>
            <p className="mt-1 text-sm text-stone-400">
              {records.length === 0
                ? 'Your evaluated actions and board moves will appear here.'
                : `${records.length} ${records.length === 1 ? 'move' : 'moves'} reviewed · Select any row to reopen its analysis.`}
            </p>
          </div>

          {records.length > 0 && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#1c1f26] border border-white/8">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'strong', label: 'Strong' },
                  { id: 'weak', label: 'Errors' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    filter === tab.id
                      ? 'bg-stone-100 text-slate-950 font-semibold'
                      : 'text-stone-400 hover:text-stone-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {records.length === 0 ? (
          <div className="py-12 text-center border-b border-white/8">
            <p className="text-sm text-stone-400">
              No moves scored yet. Share your screen or upload a screenshot above to start rating moves live.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center border-b border-white/8">
            <p className="text-sm text-stone-400">
              No moves match this filter yet.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {filtered.map((record) => {
              const meta = RATING_META[record.rating];
              return (
                <button
                  key={record.id}
                  type="button"
                  onClick={() => onSelectRecord(record)}
                  className="w-full py-4 px-2 sm:px-3 flex items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="font-mono text-xs text-stone-500 tabular-nums w-7 shrink-0">
                      {record.moveNumber}.
                    </span>
                    <ChessBadge rating={record.rating} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-stone-100 truncate">
                        {record.action}
                      </p>
                      <p className="text-xs text-stone-400 mt-0.5 truncate">
                        <span className={`font-medium ${meta.textClass}`}>
                          {meta.label}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{record.explanation}</span>
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className="text-sm font-bold text-stone-100">
                      {formatEval(record.evalScore)}
                    </div>
                    <div
                      className={`text-[11px] font-semibold ${
                        record.evalDelta >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {record.evalDelta >= 0 ? '+' : ''}
                      {record.evalDelta.toFixed(1)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Chess Classification Scale */}
      <section id="scale" className="scroll-mt-24">
        <div className="pb-5 border-b border-white/10">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-stone-100">
            Classification Scale
          </h2>
          <p className="mt-1 text-sm text-stone-400">
            Every action earns exactly one rating based on impact, risk, and optimality.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6 pt-6">
          {RATING_ORDER.map((ratingId) => {
            const meta = RATING_META[ratingId];
            return (
              <div
                key={ratingId}
                className="flex items-start gap-3.5 pb-5 border-b border-white/8"
              >
                <ChessBadge rating={ratingId} size="md" className="mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className={`text-sm font-semibold ${meta.textClass}`}>
                      {meta.label}
                    </h3>
                    <span className="font-mono text-xs tabular-nums text-stone-400">
                      {counts[ratingId]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-stone-400">
                    {meta.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
