import { MapPin, Trophy, Zap } from 'lucide-react';
import type { MatchRecord, MatchScorecard } from '../types';

interface ScoreboardProps {
  match: MatchRecord;
  scorecard: MatchScorecard;
  lastBallFlash?: boolean;
}

function getBadgeStyle(badge: string): string {
  if (badge.startsWith('W')) {
    return 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/50';
  }
  if (badge === '6') {
    return 'bg-amber-500/25 text-amber-300 ring-1 ring-amber-400/60';
  }
  if (badge === '4') {
    return 'bg-turf-500/25 text-turf-300 ring-1 ring-turf-400/60';
  }
  if (badge.includes('Wd') || badge.includes('Nb')) {
    return 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/40';
  }
  if (badge === '0') {
    return 'bg-stadium-800 text-slate-400 ring-1 ring-stadium-600/80';
  }
  return 'bg-stadium-700 text-slate-100 ring-1 ring-stadium-600';
}

export function Scoreboard({ match, scorecard }: ScoreboardProps) {
  const inn1 = scorecard.innings.find((i) => i.innings === 1);
  const statusLabel =
    scorecard.status === 'live'
      ? `INNINGS ${scorecard.currentInnings} · LIVE`
      : scorecard.status === 'innings_break'
        ? 'INNINGS BREAK'
        : scorecard.status === 'completed'
          ? 'MATCH COMPLETED'
          : 'UPCOMING';

  return (
    <section
      aria-label="Live scoreboard"
      className="relative overflow-hidden rounded-2xl border border-stadium-700/80 bg-gradient-to-br from-stadium-850 via-stadium-900 to-stadium-950 p-4 shadow-xl sm:p-5"
    >
      {/* Subtle top glow */}
      <div
        className="pointer-events-none absolute -top-24 right-0 h-48 w-48 rounded-full bg-turf-500/10 blur-3xl"
        aria-hidden="true"
      />

      {/* Top meta row */}
      <div className="relative flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
              scorecard.status === 'live'
                ? 'bg-turf-500/15 text-turf-400'
                : scorecard.status === 'innings_break'
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-slate-500/15 text-slate-300'
            }`}
          >
            {scorecard.status === 'live' && (
              <span className="h-1.5 w-1.5 rounded-full bg-turf-400 animate-pulse" />
            )}
            {statusLabel}
          </span>
          <span className="rounded-full bg-stadium-800 px-2 py-0.5 text-[11px] font-medium text-slate-400">
            {match.format}
          </span>
          {match.isDemo && (
            <span className="hidden rounded-full bg-stadium-800 px-2 py-0.5 text-[11px] text-slate-400 sm:inline">
              Loop #{scorecard.loopNumber} · Seq #{scorecard.lastSeq}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 text-[11px] text-slate-400">
          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate max-w-[200px] sm:max-w-none">{match.venue}</span>
        </div>
      </div>

      {/* Main score hero */}
      <div className="relative mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="text-sm font-medium text-slate-400">
            {scorecard.battingTeam}{' '}
            <span className="text-slate-600">vs {scorecard.bowlingTeam}</span>
          </div>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="font-display text-4xl font-bold tracking-tight text-white tabular-nums sm:text-5xl">
              {scorecard.runs}/{scorecard.wickets}
            </span>
            <span className="text-lg font-semibold text-turf-400 tabular-nums sm:text-xl">
              ({scorecard.overs}
              <span className="text-xs font-normal text-slate-500">
                {' '}
                / {scorecard.oversPerInnings}
              </span>
              )
            </span>
          </div>

          {scorecard.currentInnings === 2 && inn1 && (
            <p className="mt-1 text-xs text-slate-400 tabular-nums">
              1st Innings: <strong className="text-slate-200">{inn1.battingTeam}</strong>{' '}
              {inn1.runs}/{inn1.wickets} ({inn1.overs})
            </p>
          )}
        </div>

        {/* Rates & Chase strip */}
        <div className="flex flex-wrap gap-2">
          <div className="rounded-xl border border-stadium-700 bg-stadium-850/90 px-3 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              CRR
            </div>
            <div className="mt-0.5 text-base font-bold text-white tabular-nums">
              {scorecard.runRate.toFixed(2)}
            </div>
          </div>

          {scorecard.target !== null && (
            <>
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300/80">
                  Target
                </div>
                <div className="mt-0.5 text-base font-bold text-amber-300 tabular-nums">
                  {scorecard.target}
                </div>
              </div>
              <div className="rounded-xl border border-stadium-700 bg-stadium-850/90 px-3 py-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  RRR
                </div>
                <div className="mt-0.5 text-base font-bold text-white tabular-nums">
                  {(scorecard.requiredRunRate ?? 0).toFixed(2)}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Chase equation / Result banner */}
      {scorecard.resultText ? (
        <div className="relative mt-3 flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3.5 py-2 text-sm font-semibold text-amber-200">
          <Trophy className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <span>{scorecard.resultText}</span>
        </div>
      ) : scorecard.target !== null && scorecard.status === 'live' ? (
        <div className="relative mt-3 flex items-center gap-2 rounded-xl border border-stadium-700 bg-stadium-850/70 px-3.5 py-2 text-xs font-medium text-slate-200 tabular-nums">
          <Zap className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
          <span>
            {scorecard.battingTeam} need{' '}
            <strong className="text-amber-300">{scorecard.requiredRuns}</strong> runs from{' '}
            <strong className="text-white">{scorecard.ballsRemaining}</strong> balls
          </span>
        </div>
      ) : null}

      {/* On-field players + This Over */}
      <div className="relative mt-4 grid grid-cols-1 gap-3 border-t border-stadium-700/70 pt-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {/* Batters */}
        <div className="space-y-1.5 text-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            At the crease · P&apos;ship {scorecard.partnership.runs} ({scorecard.partnership.balls})
          </div>
          {scorecard.striker ? (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-stadium-800/60 px-2.5 py-1.5">
              <span className="font-semibold text-white truncate">
                {scorecard.striker.name}
                <span className="ml-1 text-turf-400" aria-label="on strike">
                  *
                </span>
              </span>
              <span className="shrink-0 font-semibold text-white tabular-nums">
                {scorecard.striker.runs}
                <span className="ml-1 font-normal text-slate-400">
                  ({scorecard.striker.balls})
                </span>
              </span>
            </div>
          ) : (
            <div className="text-slate-500">Waiting for first ball…</div>
          )}
          {scorecard.nonStriker && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1 text-slate-300">
              <span className="truncate">{scorecard.nonStriker.name}</span>
              <span className="shrink-0 tabular-nums">
                {scorecard.nonStriker.runs}
                <span className="ml-1 text-slate-500">({scorecard.nonStriker.balls})</span>
              </span>
            </div>
          )}
        </div>

        {/* Bowler */}
        <div className="space-y-1.5 text-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Current bowler
          </div>
          {scorecard.currentBowler ? (
            <div className="rounded-lg bg-stadium-800/60 px-2.5 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-white truncate">
                  {scorecard.currentBowler.name}
                </span>
                <span className="shrink-0 font-bold text-turf-400 tabular-nums">
                  {scorecard.currentBowler.wickets}-{scorecard.currentBowler.runsConceded}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                Overs {scorecard.currentBowler.overs} · Econ{' '}
                {scorecard.currentBowler.economy.toFixed(2)}
              </div>
            </div>
          ) : (
            <div className="text-slate-500">Bowler ready…</div>
          )}
        </div>

        {/* This Over */}
        <div className="space-y-1.5 text-xs sm:col-span-2 lg:col-span-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            This over ({scorecard.startedOver || 1})
          </div>
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Balls in current over">
            {scorecard.thisOver.length === 0 ? (
              <span className="text-slate-500">Over about to begin…</span>
            ) : (
              scorecard.thisOver.map((b, i) => (
                <span
                  key={`${scorecard.startedOver}-${i}-${b}`}
                  className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg px-2 text-xs font-bold tabular-nums animate-pop-badge ${getBadgeStyle(b)}`}
                >
                  {b}
                </span>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
