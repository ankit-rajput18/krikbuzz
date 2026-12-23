import { useState } from 'react';
import { Award, CheckCircle2, Lock, Target, Trophy } from 'lucide-react';
import { ApiError } from '../api';
import type {
  LeaderboardEntry,
  MatchScorecard,
  PredictionBucket,
  PredictionRecord,
  User,
} from '../types';

interface PredictionsPanelProps {
  scorecard: MatchScorecard;
  user: User | null;
  myPredictions: PredictionRecord[];
  leaderboard: LeaderboardEntry[];
  lastScoredBanner: { innings: number; scoredOver: number; actualRuns: number; actualBucket: string } | null;
  onPredict: (innings: 1 | 2, over: number, bucket: PredictionBucket) => Promise<void>;
  onOpenAuth: () => void;
}

const BUCKETS: Array<{ value: PredictionBucket; label: string; sub: string }> = [
  { value: '0-5', label: '0–5', sub: 'Tight over' },
  { value: '6-10', label: '6–10', sub: 'Steady over' },
  { value: '11+', label: '11+', sub: 'Big over' },
];

export function PredictionsPanel({
  scorecard,
  user,
  myPredictions,
  leaderboard,
  lastScoredBanner,
  onPredict,
  onOpenAuth,
}: PredictionsPanelProps) {
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const targetOver = scorecard.nextPredictableOver;
  const targetInnings = scorecard.currentInnings;

  const isLockedForNext =
    scorecard.status === 'completed' ||
    (scorecard.startedOver >= scorecard.oversPerInnings &&
      scorecard.legalBalls >= scorecard.oversPerInnings * 6);

  const existingForTarget = myPredictions.find(
    (p) =>
      p.loopNumber === scorecard.loopNumber &&
      p.innings === targetInnings &&
      p.over === targetOver,
  );

  const handleSubmit = async () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await onPredict(targetInnings, targetOver, selectedBucket);
      setFeedback({
        type: 'ok',
        text: `Locked in ${selectedBucket} runs for Innings ${targetInnings}, Over ${targetOver}!`,
      });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Could not submit prediction';
      setFeedback({ type: 'err', text: msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Prediction Card */}
      <div className="rounded-2xl border border-stadium-700/80 bg-stadium-900/90 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
              <Target className="h-4 w-4 text-amber-400" aria-hidden="true" />
              Predict Next Over
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Innings {targetInnings} · Over {targetOver} · 10 pts exact · 3 pts adjacent
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById('live-leaderboard')
                  ?.scrollIntoView({ behavior: 'smooth' })
              }
              className="inline-flex items-center gap-1 rounded-full border border-stadium-700 bg-stadium-850 px-2 py-0.5 text-[10px] font-semibold text-turf-400 hover:border-turf-500/50"
            >
              <Trophy className="h-3 w-3" />
              Board ({leaderboard.length})
            </button>
            <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
              existingForTarget
                ? 'bg-turf-500/15 text-turf-400'
                : isLockedForNext
                  ? 'bg-rose-500/15 text-rose-300'
                  : 'bg-amber-500/15 text-amber-300'
            }`}
          >
            {existingForTarget ? (
              <>
                <CheckCircle2 className="h-3 w-3" /> Picked
              </>
            ) : isLockedForNext ? (
              <>
                <Lock className="h-3 w-3" /> Locked
              </>
            ) : (
              'Open'
            )}
          </span>
          </div>
        </div>

        {lastScoredBanner && (
          <div className="mt-3 rounded-xl border border-turf-500/30 bg-turf-500/10 px-3 py-2 text-xs text-turf-300">
            Over {lastScoredBanner.scoredOver} scored:{' '}
            <strong>{lastScoredBanner.actualRuns} runs</strong> (bucket{' '}
            <strong>{lastScoredBanner.actualBucket}</strong>). Leaderboard updated!
          </div>
        )}

        {existingForTarget ? (
          <div className="mt-3 rounded-xl border border-turf-500/30 bg-turf-500/10 p-3 text-center">
            <p className="text-xs text-slate-300">Your prediction for Over {targetOver}</p>
            <p className="mt-1 font-display text-2xl font-bold text-turf-400">
              {existingForTarget.bucket} runs
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {existingForTarget.status === 'scored'
                ? `Result: ${existingForTarget.actualRuns} runs (+${existingForTarget.points} pts)`
                : 'Scoring automatically when over ends…'}
            </p>
          </div>
        ) : (
          <>
            <div
              role="radiogroup"
              aria-label={`Run bucket prediction for over ${targetOver}`}
              className="mt-3 grid grid-cols-3 gap-2"
            >
              {BUCKETS.map((b) => {
                const active = selectedBucket === b.value;
                return (
                  <button
                    key={b.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={isLockedForNext || submitting}
                    onClick={() => setSelectedBucket(b.value)}
                    className={`rounded-xl border px-2 py-3 text-center transition focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:opacity-50 ${
                      active
                        ? 'border-amber-400 bg-amber-400/15 text-amber-200 shadow-sm shadow-amber-400/20'
                        : 'border-stadium-700 bg-stadium-850 text-slate-300 hover:border-stadium-600 hover:text-white'
                    }`}
                  >
                    <div className="font-display text-lg font-bold tabular-nums">
                      {b.label}
                    </div>
                    <div className="text-[10px] text-slate-400">{b.sub}</div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={isLockedForNext || submitting}
              onClick={handleSubmit}
              className="mt-3 w-full rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-stadium-950 transition hover:bg-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {!user
                ? 'Sign in to predict'
                : submitting
                  ? 'Locking in…'
                  : isLockedForNext
                    ? 'Innings locked'
                    : `Lock Prediction (${selectedBucket})`}
            </button>
          </>
        )}

        {feedback && (
          <p
            role="alert"
            className={`mt-2.5 text-xs ${
              feedback.type === 'ok' ? 'text-turf-400' : 'text-rose-400'
            }`}
          >
            {feedback.text}
          </p>
        )}

        {/* Recent user picks */}
        {myPredictions.length > 0 && (
          <div className="mt-4 border-t border-stadium-800 pt-3">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Your recent picks
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs">
              {myPredictions.slice(0, 4).map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between rounded-lg bg-stadium-850 px-2.5 py-1.5 tabular-nums"
                >
                  <span className="text-slate-300">
                    L{p.loopNumber} · Inn {p.innings} · Ov {p.over}{' '}
                    <strong className="text-white">{p.bucket}</strong>
                  </span>
                  {p.status === 'scored' ? (
                    <span
                      className={`font-bold ${
                        p.points === 10
                          ? 'text-turf-400'
                          : p.points === 3
                            ? 'text-amber-300'
                            : 'text-slate-500'
                      }`}
                    >
                      +{p.points} pts
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-500">Pending</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Live Leaderboard */}
      <div
        id="live-leaderboard"
        className="rounded-2xl border border-stadium-700/80 bg-stadium-900/90 p-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
            <Trophy className="h-4 w-4 text-turf-400" aria-hidden="true" />
            Live Leaderboard
          </h2>
          <span className="text-[11px] text-slate-500">{leaderboard.length} fans</span>
        </div>

        {leaderboard.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-stadium-700 p-5 text-center text-xs text-slate-500">
            No predictions yet — be the first on the board!
          </div>
        ) : (
          <ol className="mt-3 space-y-1.5">
            {leaderboard.slice(0, 10).map((entry) => {
              const isMe = user?.id === entry.userId;
              return (
                <li
                  key={entry.userId}
                  className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs ${
                    isMe
                      ? 'bg-turf-500/15 ring-1 ring-turf-500/40'
                      : 'bg-stadium-850/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                        entry.rank === 1
                          ? 'bg-amber-400 text-stadium-950'
                          : entry.rank === 2
                            ? 'bg-slate-300 text-stadium-950'
                            : entry.rank === 3
                              ? 'bg-amber-700 text-white'
                              : 'bg-stadium-700 text-slate-300'
                      }`}
                    >
                      {entry.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-white">
                        {entry.name} {isMe && <span className="text-turf-400">(You)</span>}
                      </div>
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        {entry.exactHits} exact · {entry.adjacentHits} close
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 font-display text-sm font-bold text-turf-400 tabular-nums">
                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                    {entry.totalPoints}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
