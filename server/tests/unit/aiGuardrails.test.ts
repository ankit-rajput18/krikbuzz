import { describe, expect, it, vi } from 'vitest';
import {
  answerDeterministically,
  generateBallCommentary,
  isQuestionOutOfScope,
  moderateChatMessage,
  verifyAnswerNumbersGrounded,
  type BallRecord,
  type MatchFacts,
  type MatchScorecard,
} from '../../src/services/aiService.js';

const sampleFacts: MatchFacts = {
  matchId: 'demo',
  title: 'Mumbai Mavericks vs Bengaluru Strikers',
  teamA: 'Mumbai Mavericks',
  teamB: 'Bengaluru Strikers',
  venue: 'Wankhede Stadium',
  status: 'live',
  loopNumber: 1,
  oversPerInnings: 5,
  currentInnings: 1,
  battingTeam: 'Mumbai Mavericks',
  bowlingTeam: 'Bengaluru Strikers',
  score: '34/1',
  runs: 34,
  wickets: 1,
  overs: '2.0',
  runRate: 17,
  target: null,
  requiredRuns: null,
  ballsRemaining: null,
  requiredRunRate: null,
  resultText: null,
  totalBallsRecorded: 12,
  foursCount: 3,
  sixesCount: 2,
  dotBallsCount: 3,
  extrasTotal: 1,
  topScorer: {
    name: 'Rohit Sharma',
    runs: 22,
    balls: 8,
    team: 'Mumbai Mavericks',
    strikeRate: 275,
  },
  topWicketTaker: {
    name: 'Mohammed Siraj',
    wickets: 1,
    runsConceded: 14,
    overs: '1.0',
    team: 'Bengaluru Strikers',
  },
  batters: [
    {
      team: 'Mumbai Mavericks',
      name: 'Rohit Sharma',
      runs: 22,
      balls: 8,
      fours: 2,
      sixes: 2,
      strikeRate: 275,
      isOut: false,
      dismissal: null,
    },
  ],
  bowlers: [
    {
      team: 'Bengaluru Strikers',
      name: 'Mohammed Siraj',
      overs: '1.0',
      runsConceded: 14,
      wickets: 1,
      wides: 0,
      noBalls: 0,
      economy: 14,
    },
  ],
  inningsSummaries: [],
  lastFiveBalls: [],
};

const sampleBall: BallRecord = {
  id: 'ball-1',
  matchId: 'demo',
  loopNumber: 1,
  seq: 1,
  innings: 1,
  over: 1,
  ballInOver: 1,
  isLegal: true,
  battingTeam: 'Mumbai Mavericks',
  bowlingTeam: 'Bengaluru Strikers',
  batsman: 'Rohit Sharma',
  nonStriker: 'Ishan Kishan',
  bowler: 'Mohammed Siraj',
  runsBatter: 0,
  runsExtra: 0,
  totalRuns: 0,
  extraType: 'none',
  isWicket: false,
  wicketType: null,
  dismissedPlayer: null,
  commentary: null,
  commentarySource: null,
  createdAt: new Date(0).toISOString(),
};

const sampleScorecard: MatchScorecard = {
  matchId: 'demo',
  loopNumber: 1,
  status: 'live',
  oversPerInnings: 5,
  currentInnings: 1,
  startedOver: 1,
  nextPredictableOver: 1,
  runs: 0,
  wickets: 0,
  legalBalls: 1,
  overs: '0.1',
  runRate: 0,
  target: null,
  requiredRuns: null,
  ballsRemaining: null,
  requiredRunRate: null,
  battingTeam: 'Mumbai Mavericks',
  bowlingTeam: 'Bengaluru Strikers',
  striker: null,
  nonStriker: null,
  currentBowler: null,
  thisOver: [],
  partnership: { runs: 0, balls: 0 },
  lastSeq: 1,
  resultText: null,
  innings: [],
};

describe('aiService guardrails', () => {
  it('uses deterministic commentary without calling Gemini when disabled', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = await generateBallCommentary(sampleBall, sampleScorecard, false);
      expect(result.source).toBe('fallback');
      expect(result.text).toContain('Dot ball!');
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('flags out-of-scope questions so the AI refuses instead of hallucinating', () => {
    expect(isQuestionOutOfScope('What is the weather forecast at Wankhede?')).toBe(true);
    expect(isQuestionOutOfScope('Who will win this match?')).toBe(true);
    expect(isQuestionOutOfScope('What is Rohit Sharma salary?')).toBe(true);
    expect(isQuestionOutOfScope('Who is the top scorer?')).toBe(false);
  });

  it('answers grounded match questions accurately from MatchFacts', () => {
    const res = answerDeterministically('Who is the top scorer?', sampleFacts);
    expect(res.grounded).toBe(true);
    expect(res.answer).toContain('Rohit Sharma');
    expect(res.answer).toContain('22');

    const wkts = answerDeterministically('Who has the most wickets?', sampleFacts);
    expect(wkts.grounded).toBe(true);
    expect(wkts.answer).toContain('Mohammed Siraj');

    const sixes = answerDeterministically('How many sixes so far?', sampleFacts);
    expect(sixes.grounded).toBe(true);
    expect(sixes.answer).toContain('2 sixes');
  });

  it('rejects invented numbers during numeric grounding verification', () => {
    expect(verifyAnswerNumbersGrounded('Rohit has 22 runs off 8 balls.', sampleFacts)).toBe(true);
    expect(verifyAnswerNumbersGrounded('Rohit has 89 runs off 31 balls.', sampleFacts)).toBe(false);
  });

  it('blocks abusive chat messages and allows normal cricket banter', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 429 }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      const bad1 = await moderateChatMessage('You are an idiot, shut up stupid');
      expect(bad1.allowed).toBe(false);

      const bad2 = await moderateChatMessage('f**k this umpire');
      expect(bad2.allowed).toBe(false);

      const good = await moderateChatMessage('What a massive six by Rohit!!');
      expect(good.allowed).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
