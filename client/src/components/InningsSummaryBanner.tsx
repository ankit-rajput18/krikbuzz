import { Sparkles } from 'lucide-react';
import type { InningsSummaryRecord } from '../types';

interface InningsSummaryBannerProps {
  summaries: InningsSummaryRecord[];
  currentLoopNumber: number;
}

export function InningsSummaryBanner({
  summaries,
  currentLoopNumber,
}: InningsSummaryBannerProps) {
  const activeSummaries = summaries.filter((s) => s.loopNumber === currentLoopNumber);
  const shown = activeSummaries.length > 0 ? activeSummaries : summaries.slice(0, 1);

  if (shown.length === 0) return null;

  return (
    <section aria-label="AI Innings Summaries" className="space-y-3">
      {shown.map((s) => (
        <div
          key={s.id}
          className="rounded-2xl border border-turf-500/30 bg-gradient-to-br from-turf-500/10 via-stadium-900 to-stadium-900 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
              <Sparkles className="h-4 w-4 text-turf-400" aria-hidden="true" />
              Innings {s.innings} AI Summary · {s.battingTeam}
            </h3>
            <span className="rounded-full bg-stadium-800 px-2 py-0.5 text-[11px] font-semibold text-turf-400 tabular-nums">
              {s.totalRuns}/{s.totalWickets} ({s.overs}) · Loop #{s.loopNumber}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-300">{s.summaryText}</p>
          <ul className="mt-2.5 grid gap-1.5 sm:grid-cols-3">
            {s.highlights.map((h, i) => (
              <li
                key={i}
                className="rounded-xl border border-stadium-700/70 bg-stadium-950/60 p-2.5 text-[11px] leading-relaxed text-slate-200"
              >
                <span className="mr-1 font-bold text-turf-400">{i + 1}.</span>
                {h}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
