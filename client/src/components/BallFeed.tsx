import { Sparkles } from 'lucide-react';
import type { BallRecord } from '../types';

interface BallFeedProps {
  balls: BallRecord[];
  loading: boolean;
}

function ballPill(ball: BallRecord): { label: string; cls: string } {
  if (ball.isWicket) {
    return {
      label: 'W',
      cls: 'bg-rose-500 text-white shadow-sm shadow-rose-500/40',
    };
  }
  if (ball.extraType === 'wide') {
    return { label: `${ball.runsExtra}Wd`, cls: 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/50' };
  }
  if (ball.extraType === 'no_ball') {
    return { label: `${ball.totalRuns}Nb`, cls: 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/50' };
  }
  if (ball.extraType === 'bye') {
    return { label: `${ball.runsExtra}B`, cls: 'bg-slate-600/40 text-slate-200' };
  }
  if (ball.extraType === 'leg_bye') {
    return { label: `${ball.runsExtra}Lb`, cls: 'bg-slate-600/40 text-slate-200' };
  }
  if (ball.runsBatter === 6) {
    return {
      label: '6',
      cls: 'bg-amber-400 text-stadium-950 shadow-sm shadow-amber-400/30',
    };
  }
  if (ball.runsBatter === 4) {
    return {
      label: '4',
      cls: 'bg-turf-500 text-stadium-950 shadow-sm shadow-turf-500/30',
    };
  }
  if (ball.runsBatter === 0) {
    return { label: '•', cls: 'bg-stadium-800 text-slate-400 ring-1 ring-stadium-700' };
  }
  return { label: String(ball.runsBatter), cls: 'bg-stadium-700 text-white' };
}

export function BallFeed({ balls, loading }: BallFeedProps) {
  const latestBall = balls[0];

  if (loading && balls.length === 0) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading ball-by-ball feed">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-20 animate-pulse rounded-xl border border-stadium-800 bg-stadium-900"
          />
        ))}
      </div>
    );
  }

  if (balls.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-stadium-700 bg-stadium-900/50 p-10 text-center">
        <p className="text-sm font-medium text-slate-300">No deliveries yet</p>
        <p className="mt-1 text-xs text-slate-500">
          Live balls will appear here automatically as soon as play starts.
        </p>
      </div>
    );
  }

  return (
    <div className="max-h-[420px] space-y-2.5 overflow-y-auto overscroll-contain touch-pan-y pr-1 lg:max-h-[580px]">
      {/* Screen-reader live announcement for newest ball */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {latestBall &&
          `Over ${latestBall.over - 1}.${latestBall.ballInOver}, ${latestBall.bowler} to ${latestBall.batsman}: ${latestBall.commentary || `${latestBall.totalRuns} runs`}`}
      </div>

      {balls.map((ball, idx) => {
        const pill = ballPill(ball);
        const overDisplay = `${ball.over - 1}.${ball.ballInOver}`;
        const isNewest = idx === 0;
        return (
          <article
            key={ball.id || ball.seq}
            className={`group rounded-xl border p-3.5 transition ${
              ball.isWicket
                ? 'border-rose-500/40 bg-rose-500/5'
                : ball.runsBatter === 6
                  ? 'border-amber-500/35 bg-amber-500/5'
                  : ball.runsBatter === 4
                    ? 'border-turf-500/30 bg-turf-500/5'
                    : 'border-stadium-800 bg-stadium-900/80 hover:border-stadium-700'
            } ${isNewest ? 'animate-slide-in' : ''}`}
          >
            <div className="flex items-start gap-3">
              {/* Over + run pill */}
              <div className="flex w-11 shrink-0 flex-col items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                  {overDisplay}
                </span>
                <span
                  className={`flex h-9 min-w-[2.25rem] items-center justify-center rounded-xl px-1.5 text-sm font-extrabold tabular-nums ${pill.cls}`}
                >
                  {pill.label}
                </span>
              </div>

              {/* Commentary body */}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-300">
                    <span className="text-white">{ball.bowler}</span>
                    <span className="mx-1 text-slate-500">to</span>
                    <span className="text-white">{ball.batsman}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-500 tabular-nums">
                    <span>Inn {ball.innings}</span>
                    <span>·</span>
                    <span>#{ball.seq}</span>
                  </div>
                </div>

                {ball.commentary ? (
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
                    {ball.commentary}
                  </p>
                ) : (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 italic">
                    <Sparkles className="h-3.5 w-3.5 animate-pulse text-turf-400/70" />
                    Generating AI commentary…
                  </p>
                )}

                {ball.commentary && ball.commentarySource === 'gemini' && (
                  <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-medium text-turf-400/80">
                    <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                    AI Commentary
                  </span>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
