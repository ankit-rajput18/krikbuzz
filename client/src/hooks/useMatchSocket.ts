import { useEffect, useRef, useState } from 'react';
import { getWsBaseUrl } from '../api';
import type {
  BallRecord,
  ChatMessageRecord,
  InningsSummaryRecord,
  LeaderboardEntry,
  MatchScorecard,
} from '../types';

export type ConnectionState = 'connecting' | 'syncing' | 'live' | 'reconnecting';

interface UseMatchSocketCallbacks {
  onBall: (ball: BallRecord, scorecard?: MatchScorecard, replayed?: boolean) => void;
  onCommentary: (seq: number, commentary: string, source: 'gemini' | 'fallback') => void;
  onChat: (message: ChatMessageRecord) => void;
  onLeaderboard: (
    leaderboard: LeaderboardEntry[],
    meta: { innings: number; scoredOver: number; actualRuns: number; actualBucket: string },
  ) => void;
  onSummary: (summary: InningsSummaryRecord) => void;
  onMatchState: (scorecard: MatchScorecard) => void;
}

export function useMatchSocket(
  matchId: string,
  initialSinceSeq: number,
  callbacks: UseMatchSocketCallbacks,
  enabled = true,
) {
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [replayedCount, setReplayedCount] = useState(0);
  const lastSeqRef = useRef(initialSinceSeq);
  const cbRef = useRef(callbacks);
  cbRef.current = callbacks;

  useEffect(() => {
    lastSeqRef.current = initialSinceSeq;
  }, [matchId, initialSinceSeq]);

  useEffect(() => {
    if (!enabled) return;
    let closedByUser = false;
    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;
    let attempt = 0;

    const connect = () => {
      if (closedByUser) return;
      setConnectionState(attempt === 0 ? 'connecting' : 'reconnecting');

      const wsUrl = `${getWsBaseUrl()}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        setConnectionState('syncing');
        attempt = 0;
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data));
          switch (msg.type) {
            case 'ball': {
              const seq = Number(msg.seq);
              if (seq > lastSeqRef.current) {
                lastSeqRef.current = seq;
              }
              cbRef.current.onBall(
                msg.ball as BallRecord,
                msg.scorecard as MatchScorecard | undefined,
                Boolean(msg.replayed),
              );
              break;
            }
            case 'commentary':
              cbRef.current.onCommentary(
                Number(msg.seq),
                String(msg.commentary),
                msg.commentarySource as 'gemini' | 'fallback',
              );
              break;
            case 'chat':
              cbRef.current.onChat(msg.message as ChatMessageRecord);
              break;
            case 'leaderboard':
              cbRef.current.onLeaderboard(msg.leaderboard as LeaderboardEntry[], {
                innings: Number(msg.innings),
                scoredOver: Number(msg.scoredOver),
                actualRuns: Number(msg.actualRuns),
                actualBucket: String(msg.actualBucket),
              });
              break;
            case 'summary':
              cbRef.current.onSummary(msg.summary as InningsSummaryRecord);
              break;
            case 'match_state':
              if (msg.scorecard) {
                cbRef.current.onMatchState(msg.scorecard as MatchScorecard);
              }
              break;
            case 'ready':
              setReplayedCount(Number(msg.replayedCount || 0));
              setConnectionState('live');
              break;
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (closedByUser) return;
        setConnectionState('reconnecting');
        const delay = Math.min(1000 * 2 ** attempt, 8000);
        attempt += 1;
        retryTimer = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      closedByUser = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      ws?.close();
    };
  }, [matchId, enabled]);

  return { connectionState, replayedCount, lastSeqRef };
}
