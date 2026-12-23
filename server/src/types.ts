export type UserRole = 'fan' | 'admin';

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
}

export interface AuthPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export type ExtraType = 'none' | 'wide' | 'no_ball' | 'bye' | 'leg_bye';

export type WicketType =
  | 'bowled'
  | 'caught'
  | 'lbw'
  | 'run_out'
  | 'stumped'
  | 'caught_and_bowled';

export type MatchStatus = 'live' | 'innings_break' | 'completed' | 'upcoming';

export interface TeamPlayer {
  name: string;
  role: 'batter' | 'allrounder' | 'bowler' | 'keeper';
}

export interface MatchRecord {
  id: string;
  title: string;
  shortTitle: string;
  teamA: string;
  teamB: string;
  teamAShort: string;
  teamBShort: string;
  venue: string;
  format: string;
  oversPerInnings: number;
  status: MatchStatus;
  loopNumber: number;
  currentInnings: 1 | 2;
  target: number | null;
  lastSeq: number;
  resultText: string | null;
  isDemo: boolean;
  simPaused: boolean;
  updatedAt: string;
  createdAt: string;
}

export interface BallRecord {
  id: string;
  matchId: string;
  loopNumber: number;
  seq: number;
  innings: 1 | 2;
  over: number; // 1-indexed (Over 1 has legal balls 1..6)
  ballInOver: number; // 1..6 (0 or current count for extras before legal ball)
  isLegal: boolean;
  battingTeam: string;
  bowlingTeam: string;
  batsman: string;
  nonStriker: string;
  bowler: string;
  runsBatter: number;
  runsExtra: number;
  totalRuns: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: WicketType | null;
  dismissedPlayer: string | null;
  commentary: string | null;
  commentarySource: 'gemini' | 'fallback' | null;
  createdAt: string;
}

export interface BatterStats {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissal: string | null;
  onStrike: boolean;
}

export interface BowlerStats {
  name: string;
  legalBalls: number;
  overs: string;
  runsConceded: number;
  wickets: number;
  wides: number;
  noBalls: number;
  economy: number;
  isCurrent: boolean;
}

export interface OverSummary {
  innings: 1 | 2;
  over: number;
  runs: number;
  wickets: number;
  extras: number;
  legalBalls: number;
  completed: boolean;
  events: string[];
  bowler: string;
}

export interface FallOfWicket {
  wicketNumber: number;
  runs: number;
  overs: string;
  player: string;
  wicketType: string;
}

export interface InningsScorecard {
  innings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: {
    total: number;
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
  };
  batters: BatterStats[];
  bowlers: BowlerStats[];
  fallOfWickets: FallOfWicket[];
  overSummaries: OverSummary[];
  recentBalls: string[];
  isCompleted: boolean;
}

export interface MatchScorecard {
  matchId: string;
  loopNumber: number;
  status: MatchStatus;
  oversPerInnings: number;
  currentInnings: 1 | 2;
  /** 1-indexed over currently in progress (0 if no balls bowled yet in current innings) */
  startedOver: number;
  /** 1-indexed next over open for predictions */
  nextPredictableOver: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  target: number | null;
  requiredRuns: number | null;
  ballsRemaining: number | null;
  requiredRunRate: number | null;
  battingTeam: string;
  bowlingTeam: string;
  striker: BatterStats | null;
  nonStriker: BatterStats | null;
  currentBowler: BowlerStats | null;
  thisOver: string[];
  partnership: { runs: number; balls: number };
  lastSeq: number;
  resultText: string | null;
  innings: InningsScorecard[];
}

export interface PredictionRecord {
  id: string;
  matchId: string;
  loopNumber: number;
  userId: string;
  userName?: string;
  innings: 1 | 2;
  over: number;
  bucket: PredictionBucket;
  actualRuns: number | null;
  actualBucket: PredictionBucket | null;
  points: number | null;
  status: 'pending' | 'scored';
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  totalPoints: number;
  predictionsCount: number;
  scoredCount: number;
  exactHits: number;
  adjacentHits: number;
}

export interface ChatMessageRecord {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  text: string;
  createdAt: string;
}

export interface InningsSummaryRecord {
  id: string;
  matchId: string;
  loopNumber: number;
  innings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  totalRuns: number;
  totalWickets: number;
  overs: string;
  summaryText: string;
  highlights: string[];
  source: 'gemini' | 'fallback';
  createdAt: string;
}

export type RealtimeEvent =
  | {
      type: 'ball';
      matchId: string;
      seq: number;
      ball: BallRecord;
      scorecard: MatchScorecard;
      loopNumber: number;
      innings: 1 | 2;
      over: number;
      ballInOver: number;
      isLegal: boolean;
      runsBatter: number;
      runsExtra: number;
      totalRuns: number;
      extraType: ExtraType;
      isWicket: boolean;
      wicketType: WicketType | null;
      batsman: string;
      bowler: string;
      commentary: string | null;
    }
  | {
      type: 'commentary';
      matchId: string;
      seq: number;
      commentary: string;
      commentarySource: 'gemini' | 'fallback';
    }
  | {
      type: 'chat';
      matchId: string;
      message: ChatMessageRecord;
    }
  | {
      type: 'leaderboard';
      matchId: string;
      innings: 1 | 2;
      scoredOver: number;
      actualRuns: number;
      actualBucket: PredictionBucket;
      leaderboard: LeaderboardEntry[];
    }
  | {
      type: 'summary';
      matchId: string;
      summary: InningsSummaryRecord;
    }
  | {
      type: 'match_state';
      matchId: string;
      status: MatchStatus;
      loopNumber: number;
      currentInnings: 1 | 2;
      resultText: string | null;
      scorecard: MatchScorecard;
    };
