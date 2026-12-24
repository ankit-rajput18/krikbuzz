import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  ClipboardList,
  MessageSquare,
  RefreshCw,
  Target,
  X,
} from 'lucide-react';
import { api, ApiError } from './api';
import { useAuth } from './hooks/useAuth';
import { useMatchSocket } from './hooks/useMatchSocket';
import { Header } from './components/Header';
import { Scoreboard } from './components/Scoreboard';
import { BallFeed } from './components/BallFeed';
import { PredictionsPanel } from './components/PredictionsPanel';
import { ChatPanel } from './components/ChatPanel';
import { AskMatchPanel } from './components/AskMatchPanel';
import { ScorecardDetails } from './components/ScorecardDetails';
import { InningsSummaryBanner } from './components/InningsSummaryBanner';
import { AuthModal } from './components/AuthModal';
import { AdminControls } from './components/AdminControls';
import type {
  BallRecord,
  ChatMessageRecord,
  InningsSummaryRecord,
  LeaderboardEntry,
  MatchRecord,
  MatchScorecard,
  PredictionBucket,
  PredictionRecord,
} from './types';

type LeftTab = 'feed' | 'scorecard';
type RightTab = 'predict' | 'chat' | 'ask';
type MobileTab = 'feed' | 'predict' | 'chat' | 'ask' | 'scorecard';

export function App() {
  const { token, user, login, signup, logout } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);

  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [activeMatchId, setActiveMatchId] = useState('demo');
  const [match, setMatch] = useState<MatchRecord | null>(null);
  const [scorecard, setScorecard] = useState<MatchScorecard | null>(null);
  const [balls, setBalls] = useState<BallRecord[]>([]);
  const [summaries, setSummaries] = useState<InningsSummaryRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myPredictions, setMyPredictions] = useState<PredictionRecord[]>([]);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [lastScoredBanner, setLastScoredBanner] = useState<{
    innings: number;
    scoredOver: number;
    actualRuns: number;
    actualBucket: string;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOfflineCache, setIsOfflineCache] = useState(false);
  const [wicketToast, setWicketToast] = useState<string | null>(null);
  const [initialSinceSeq, setInitialSinceSeq] = useState(0);
  const [socketEnabled, setSocketEnabled] = useState(false);
  const [wicketAlerts, setWicketAlerts] = useState(() => {
    try {
      return (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        localStorage.getItem('krikbuzz_wicket_alerts') === 'true'
      );
    } catch {
      return false;
    }
  });

  const [leftTab, setLeftTab] = useState<LeftTab>('feed');
  const [rightTab, setRightTab] = useState<RightTab>('predict');
  const [mobileTab, setMobileTab] = useState<MobileTab | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);

  useEffect(() => {
    if (!mobileTab) {
      setSheetVisible(false);
      return;
    }
    setSheetVisible(false);
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setSheetVisible(true));
    });
    return () => cancelAnimationFrame(id);
  }, [mobileTab]);

  const refreshScorecardAndPicks = useCallback(
    async (matchId: string) => {
      try {
        const [detail, lb] = await Promise.all([
          api.getMatchDetail(matchId),
          api.getLeaderboard(matchId),
        ]);
        setMatch(detail.match);
        setScorecard(detail.scorecard);
        setSummaries(detail.summaries);
        setLeaderboard(lb.leaderboard);
        if (token) {
          const mine = await api.getMyPredictions(matchId, token);
          setMyPredictions(mine.predictions);
        }
      } catch {
        // Ignore transient refresh failure
      }
    },
    [token],
  );

  // Initial load for matches + active match state
  const loadMatch = useCallback(
    async (matchId: string) => {
      setLoading(true);
      setError(null);
      setLastScoredBanner(null);
      try {
        const [matchesRes, detailRes, ballsRes, lbRes, chatRes] = await Promise.all([
          api.listMatches(),
          api.getMatchDetail(matchId),
          api.getBallsSince(matchId, 0),
          api.getLeaderboard(matchId),
          api.getChat(matchId),
        ]);
        setMatches(matchesRes.matches);
        setMatch(detailRes.match);
        setScorecard(detailRes.scorecard);
        setSummaries(detailRes.summaries);
        setLeaderboard(lbRes.leaderboard);
        setMessages(chatRes.messages);
        setIsOfflineCache(false);

        try {
          localStorage.setItem(
            `krikbuzz_offline_${matchId}`,
            JSON.stringify({
              match: detailRes.match,
              scorecard: detailRes.scorecard,
              summaries: detailRes.summaries,
              savedAt: new Date().toISOString(),
            }),
          );
        } catch {
          // Ignore storage quota errors
        }

        const sortedDesc = [...ballsRes.balls]
          .filter((b) => b.loopNumber === detailRes.match.loopNumber)
          .sort((a, b) => b.seq - a.seq);
        setBalls(sortedDesc);
        setInitialSinceSeq(ballsRes.latestSeq);
        setSocketEnabled(true);

        if (token) {
          const mine = await api.getMyPredictions(matchId, token);
          setMyPredictions(mine.predictions);
        } else {
          setMyPredictions([]);
        }
      } catch (err) {
        try {
          const cachedRaw = localStorage.getItem(`krikbuzz_offline_${matchId}`);
          if (cachedRaw) {
            const cached = JSON.parse(cachedRaw) as {
              match: MatchRecord;
              scorecard: MatchScorecard;
              summaries: InningsSummaryRecord[];
            };
            setMatch(cached.match);
            setScorecard(cached.scorecard);
            setSummaries(cached.summaries || []);
            setIsOfflineCache(true);
            setError(null);
            return;
          }
        } catch {
          // Ignore corrupt cache
        }
        setError(
          err instanceof ApiError
            ? err.message
            : 'Unable to reach Krikbuzz Live server. Is the API running on port 4000?',
        );
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void loadMatch(activeMatchId);
  }, [activeMatchId, loadMatch]);

  const showSystemNotification = useCallback((title: string, body: string, tag: string) => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      return;
    }
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready
        .then((reg) => reg.showNotification(title, { body, icon: '/icon.svg', tag }))
        .catch(() => {
          new Notification(title, { body, icon: '/icon.svg', tag });
        });
    } else {
      new Notification(title, { body, icon: '/icon.svg', tag });
    }
  }, []);

  const triggerWicketNotification = useCallback(
    (ball: BallRecord, nextScorecard?: MatchScorecard) => {
      const title = `WICKET! ${ball.dismissedPlayer || ball.batsman} out`;
      const scoreText = nextScorecard
        ? `${nextScorecard.battingTeam} ${nextScorecard.runs}/${nextScorecard.wickets} (${nextScorecard.overs})`
        : `${ball.battingTeam}`;
      const body = `${ball.bowler} strikes (${ball.wicketType || 'out'}) · ${scoreText}`;

      if (wicketAlerts) {
        setWicketToast(`${title} — ${body}`);
        window.setTimeout(() => setWicketToast(null), 6000);
        showSystemNotification(title, body, `wicket-${ball.seq}`);
      }
    },
    [wicketAlerts, showSystemNotification],
  );

  const handleToggleWicketAlerts = useCallback(async () => {
    if (typeof Notification === 'undefined') {
      setWicketToast('Browser notifications are not supported in this browser.');
      window.setTimeout(() => setWicketToast(null), 5000);
      return;
    }
    if (wicketAlerts) {
      setWicketAlerts(false);
      localStorage.setItem('krikbuzz_wicket_alerts', 'false');
      return;
    }
    const perm =
      Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();
    if (perm === 'granted') {
      setWicketAlerts(true);
      localStorage.setItem('krikbuzz_wicket_alerts', 'true');
      showSystemNotification(
        'Krikbuzz Live — Wicket Alerts On',
        'You will be notified whenever a wicket falls.',
        'wicket-alerts-enabled',
      );
      setWicketToast('Wicket alerts enabled! You will be notified on every wicket.');
      window.setTimeout(() => setWicketToast(null), 4000);
    } else {
      setWicketToast('Notifications are blocked. Allow notifications in your browser site settings.');
      window.setTimeout(() => setWicketToast(null), 5000);
    }
  }, [wicketAlerts, showSystemNotification]);

  // WebSocket realtime handlers with replay-before-live catch-up
  const { connectionState } = useMatchSocket(
    activeMatchId,
    initialSinceSeq,
    {
    onBall: (ball, nextScorecard, replayed) => {
      if (nextScorecard) {
        setScorecard((prev) =>
          prev && nextScorecard.lastSeq < prev.lastSeq ? prev : nextScorecard,
        );
        setIsOfflineCache(false);
        try {
          localStorage.setItem(
            `krikbuzz_offline_${activeMatchId}`,
            JSON.stringify({ match, scorecard: nextScorecard, summaries }),
          );
        } catch {
          // Ignore storage quota
        }
        setMatch((prev) =>
          prev
            ? {
                ...prev,
                status: nextScorecard.status,
                loopNumber: nextScorecard.loopNumber,
                currentInnings: nextScorecard.currentInnings,
                lastSeq: Math.max(prev.lastSeq, nextScorecard.lastSeq),
                resultText: nextScorecard.resultText,
                target: nextScorecard.target,
              }
            : prev,
        );
      } else if (!replayed) {
        void refreshScorecardAndPicks(activeMatchId);
      }

      setBalls((prev) => {
        if (prev.some((b) => b.seq === ball.seq)) return prev;
        if (!replayed && ball.isWicket) {
          triggerWicketNotification(ball, nextScorecard);
        }
        // Clear previous loop balls cleanly when a brand new loop begins
        const base =
          prev.length > 0 && prev[0].loopNumber !== ball.loopNumber ? [] : prev;
        return [ball, ...base].slice(0, 60);
      });
    },
    onCommentary: (seq, commentary, commentarySource) => {
      setBalls((prev) =>
        prev.map((b) => (b.seq === seq ? { ...b, commentary, commentarySource } : b)),
      );
    },
    onChat: (msg) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    },
    onLeaderboard: (lb, meta) => {
      setLeaderboard(lb);
      setLastScoredBanner(meta);
      if (token) {
        api
          .getMyPredictions(activeMatchId, token)
          .then((res) => setMyPredictions(res.predictions))
          .catch(() => {});
      }
    },
    onSummary: (summary) => {
      setSummaries((prev) => {
        const filtered = prev.filter((s) => s.id !== summary.id);
        return [summary, ...filtered];
      });
    },
    onMatchState: (nextScorecard) => {
      setScorecard(nextScorecard);
      setMatch((prev) =>
        prev
          ? {
              ...prev,
              status: nextScorecard.status,
              loopNumber: nextScorecard.loopNumber,
              currentInnings: nextScorecard.currentInnings,
              target: nextScorecard.target,
              resultText: nextScorecard.resultText,
            }
          : prev,
      );
      // Clear feed when loop advances
      setBalls((prev) =>
        prev.length > 0 && prev[0].loopNumber !== nextScorecard.loopNumber ? [] : prev,
      );
      if (token) {
        api
          .getMyPredictions(activeMatchId, token)
          .then((res) => setMyPredictions(res.predictions))
          .catch(() => {});
      }
    },
  }, socketEnabled);

  const handlePredict = async (
    innings: 1 | 2,
    over: number,
    bucket: PredictionBucket,
  ) => {
    if (!token) throw new ApiError(401, 'Please sign in to submit predictions');
    const { prediction } = await api.submitPrediction(
      activeMatchId,
      { innings, over, bucket },
      token,
    );
    setMyPredictions((prev) => [prediction, ...prev]);
    const lb = await api.getLeaderboard(activeMatchId);
    setLeaderboard(lb.leaderboard);
  };

  const handleSendChat = async (text: string) => {
    if (!token) throw new ApiError(401, 'Please sign in to chat');
    const { message } = await api.postChat(activeMatchId, text, token);
    setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
  };

  return (
    <div className="min-h-screen flex flex-col">
      <a href="#main-content" className="sr-only sr-only-focusable">
        Skip to match content
      </a>

      <Header
        matches={matches}
        activeMatchId={activeMatchId}
        onSelectMatch={(id) => {
          setActiveMatchId(id);
          setMobileTab('feed');
        }}
        connectionState={connectionState}
        user={user}
        wicketAlerts={wicketAlerts}
        onToggleWicketAlerts={() => void handleToggleWicketAlerts()}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={logout}
      />

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-4 py-4 pb-20 lg:pb-8">
        {wicketToast && (
          <div
            role="status"
            aria-live="assertive"
            className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-200 animate-slide-in"
          >
            {wicketToast}
          </div>
        )}
        {isOfflineCache && (
          <div
            role="status"
            className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-200"
          >
            Offline mode — showing last cached scorecard. Live updates will resume automatically when back online.
          </div>
        )}
        {error ? (
          <div
            role="alert"
            className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-8 text-center"
          >
            <p className="text-sm font-semibold text-rose-200">{error}</p>
            <button
              type="button"
              onClick={() => void loadMatch(activeMatchId)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-stadium-800 px-4 py-2 text-xs font-semibold text-white hover:bg-stadium-700"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </button>
          </div>
        ) : loading && !scorecard ? (
          <div className="space-y-4" aria-busy="true" aria-label="Loading match centre">
            <div className="h-56 animate-pulse rounded-2xl border border-stadium-800 bg-stadium-900" />
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="h-96 animate-pulse rounded-2xl bg-stadium-900 lg:col-span-7" />
              <div className="h-96 animate-pulse rounded-2xl bg-stadium-900 lg:col-span-5" />
            </div>
          </div>
        ) : (
          match &&
          scorecard && (
            <>
              <Scoreboard match={match} scorecard={scorecard} />

              {user?.role === 'admin' && token && (
                <AdminControls
                  matchId={match.id}
                  token={token}
                  paused={match.simPaused}
                  onPausedChange={(paused) =>
                    setMatch((prev) => (prev ? { ...prev, simPaused: paused } : prev))
                  }
                />
              )}

              <InningsSummaryBanner
                summaries={summaries}
                currentLoopNumber={scorecard.loopNumber}
              />

              {/* Mobile Home Ball-by-Ball Commentary (always visible below AI summary) */}
              <section aria-label="Ball-by-Ball Commentary" className="space-y-2 lg:hidden">
                <h2 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-slate-400">
                  <Activity className="h-3.5 w-3.5 text-turf-400" aria-hidden="true" />
                  Ball-by-Ball Commentary
                </h2>
                <BallFeed balls={balls} loading={loading} />
              </section>

              {/* Mobile Half-Screen Feature Sheet */}
              {mobileTab && (
                <div
                  key={mobileTab}
                  role="dialog"
                  aria-label="Match feature panel"
                  className={`fixed inset-x-0 bottom-[58px] z-20 flex flex-col rounded-t-2xl border-t border-stadium-700 bg-stadium-950/95 shadow-2xl backdrop-blur-md will-change-transform transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] lg:hidden ${
                    mobileTab === 'predict' ? 'h-[72vh]' : 'h-[50vh]'
                  } ${
                    sheetVisible
                      ? 'translate-y-0 opacity-100'
                      : 'translate-y-full opacity-0'
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-stadium-800 px-4 py-2">
                    <span className="font-display text-xs font-bold uppercase tracking-wider text-turf-400">
                      {mobileTab === 'feed'
                        ? 'Ball-by-Ball Commentary'
                        : mobileTab === 'predict'
                          ? 'Predict & Leaderboard'
                          : mobileTab === 'chat'
                            ? 'Fan Chat'
                            : mobileTab === 'ask'
                              ? 'Ask the Match'
                              : 'Full Scorecard'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMobileTab(null)}
                      aria-label="Close panel"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-stadium-800 hover:text-white focus:outline-none focus:ring-2 focus:ring-turf-400"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto p-3">
                    {mobileTab === 'feed' && <BallFeed balls={balls} loading={loading} />}
                    {mobileTab === 'scorecard' && <ScorecardDetails scorecard={scorecard} />}
                    {mobileTab === 'predict' && (
                      <PredictionsPanel
                        scorecard={scorecard}
                        user={user}
                        myPredictions={myPredictions}
                        leaderboard={leaderboard}
                        lastScoredBanner={lastScoredBanner}
                        onPredict={handlePredict}
                        onOpenAuth={() => setAuthOpen(true)}
                      />
                    )}
                    {mobileTab === 'chat' && (
                      <ChatPanel
                        messages={messages}
                        user={user}
                        onSend={handleSendChat}
                        onOpenAuth={() => setAuthOpen(true)}
                      />
                    )}
                    {mobileTab === 'ask' && (
                      <AskMatchPanel matchId={match.id} token={token} />
                    )}
                  </div>
                </div>
              )}

              {/* Desktop 2-Column Command Centre */}
              <div className="hidden gap-5 lg:grid lg:grid-cols-12">
                {/* Left: Commentary & Scorecard */}
                <div className="space-y-3 lg:col-span-7">
                  <div
                    role="tablist"
                    aria-label="Live feed and scorecard"
                    className="inline-flex rounded-xl border border-stadium-800 bg-stadium-900 p-1"
                  >
                    <button
                      role="tab"
                      type="button"
                      aria-selected={leftTab === 'feed'}
                      onClick={() => setLeftTab('feed')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-turf-400 ${
                        leftTab === 'feed'
                          ? 'bg-stadium-700 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                      Ball-by-Ball Commentary
                    </button>
                    <button
                      role="tab"
                      type="button"
                      aria-selected={leftTab === 'scorecard'}
                      onClick={() => setLeftTab('scorecard')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-turf-400 ${
                        leftTab === 'scorecard'
                          ? 'bg-stadium-700 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                      Full Scorecard
                    </button>
                  </div>

                  {leftTab === 'feed' ? (
                    <BallFeed balls={balls} loading={loading} />
                  ) : (
                    <ScorecardDetails scorecard={scorecard} />
                  )}
                </div>

                {/* Right: Predict + Leaderboard / Chat / Ask the Match */}
                <div className="space-y-3 lg:col-span-5">
                  <div
                    role="tablist"
                    aria-label="Fan engagement panels"
                    className="grid grid-cols-3 rounded-xl border border-stadium-800 bg-stadium-900 p-1"
                  >
                    {(
                      [
                        { id: 'predict', label: 'Predict', Icon: Target },
                        { id: 'chat', label: 'Fan Chat', Icon: MessageSquare },
                        { id: 'ask', label: 'Ask AI', Icon: Bot },
                      ] as const
                    ).map(({ id, label, Icon }) => {
                      const active = rightTab === id;
                      return (
                        <button
                          key={id}
                          role="tab"
                          type="button"
                          aria-selected={active}
                          onClick={() => setRightTab(id)}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-turf-400 ${
                            active
                              ? 'bg-stadium-700 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  {rightTab === 'predict' && (
                    <PredictionsPanel
                      scorecard={scorecard}
                      user={user}
                      myPredictions={myPredictions}
                      leaderboard={leaderboard}
                      lastScoredBanner={lastScoredBanner}
                      onPredict={handlePredict}
                      onOpenAuth={() => setAuthOpen(true)}
                    />
                  )}
                  {rightTab === 'chat' && (
                    <ChatPanel
                      messages={messages}
                      user={user}
                      onSend={handleSendChat}
                      onOpenAuth={() => setAuthOpen(true)}
                    />
                  )}
                  {rightTab === 'ask' && (
                    <AskMatchPanel matchId={match.id} token={token} />
                  )}
                </div>
              </div>
            </>
          )
        )}
      </main>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onLogin={login}
        onSignup={signup}
      />

      {/* Mobile Bottom Navigation Bar */}
      {match && scorecard && !error && (
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-stadium-700/80 bg-stadium-950/95 backdrop-blur-md lg:hidden"
        >
          <div role="tablist" aria-label="Match sections" className="mx-auto grid max-w-lg grid-cols-5 px-1 py-1.5">
            {(
              [
                { id: 'feed', label: 'Live Feed', Icon: Activity },
                { id: 'predict', label: 'Predict', Icon: Target },
                { id: 'chat', label: 'Chat', Icon: MessageSquare },
                { id: 'ask', label: 'Ask AI', Icon: Bot },
                { id: 'scorecard', label: 'Card', Icon: ClipboardList },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = mobileTab === id;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setMobileTab(id)}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition focus:outline-none focus:ring-2 focus:ring-turf-400 ${
                    active
                      ? 'text-turf-400'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
export default App;
