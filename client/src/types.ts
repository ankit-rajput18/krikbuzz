export type UserRole = 'fan' | 'admin';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
}

export type PredictionBucket = '0-5' | '6-10' | '11+';
export type ExtraType = 'none' | 'wide' | 'no_ball' | 'bye' | 'leg_bye';
export type MatchStatus = 'live' | 'innings_break' | 'completed' | 'upcoming';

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
  startedOver: number;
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
  scorecard?: MatchScorecard;
}

export interface BallRecord {
  id: string;
  matchId: string;
  loopNumber: number;
  seq: number;
  innings: 1 | 2;
  over: number;
  ballInOver: number;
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
  wicketType: string | null;
  dismissedPlayer: string | null;
  commentary: string | null;
  commentarySource: 'gemini' | 'fallback' | null;
  createdAt: string;
}

export interface PredictionRecord {
  id: string;
  matchId: string;
  loopNumber: number;
  userId: string;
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

export interface AskResponse {
  answer: string;
  grounded: boolean;
  refused: boolean;
  source: 'gemini' | 'deterministic';
}
