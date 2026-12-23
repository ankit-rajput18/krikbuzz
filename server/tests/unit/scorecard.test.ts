import { describe, expect, it } from 'vitest';
import {
  buildInningsScorecard,
  buildMatchScorecard,
  calculateRunRate,
  formatOvers,
} from '../../src/services/scorecardService.js';
import type { BallRecord, MatchRecord } from '../../src/types.js';

function makeBall(overrides: Partial<BallRecord> & { seq: number }): BallRecord {
  return {
    id: `ball-${overrides.seq}`,
    matchId: 'demo',
    loopNumber: 1,
    innings: 1,
    over: 1,
    ballInOver: overrides.seq,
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
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

const baseMatch: MatchRecord = {
  id: 'demo',
  title: 'MUM vs BLR',
  shortTitle: 'MUM vs BLR',
  teamA: 'Mumbai Mavericks',
  teamB: 'Bengaluru Strikers',
  teamAShort: 'MUM',
  teamBShort: 'BLR',
  venue: 'Wankhede',
  format: 'T5',
  oversPerInnings: 5,
  status: 'live',
  loopNumber: 1,
  currentInnings: 1,
  target: null,
  lastSeq: 0,
  resultText: null,
  isDemo: true,
  simPaused: false,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe('scorecardService', () => {
  it('formats overs using legal balls only', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(1)).toBe('0.1');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(13)).toBe('2.1');
  });

  it('computes run rate safely including zero balls', () => {
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRunRate(12, 6)).toBe(12);
    expect(calculateRunRate(10, 4)).toBe(15);
  });

  it('tracks wides, no-balls, byes, boundaries, and wickets accurately', () => {
    const balls: BallRecord[] = [
      makeBall({ seq: 1, over: 1, ballInOver: 1, runsBatter: 4, totalRuns: 4 }),
      makeBall({
        seq: 2,
        over: 1,
        ballInOver: 1,
        isLegal: false,
        extraType: 'wide',
        runsBatter: 0,
        runsExtra: 1,
        totalRuns: 1,
      }),
      makeBall({
        seq: 3,
        over: 1,
        ballInOver: 1,
        isLegal: false,
        extraType: 'no_ball',
        runsBatter: 1,
        runsExtra: 1,
        totalRuns: 2,
      }),
      makeBall({
        seq: 4,
        over: 1,
        ballInOver: 2,
        isLegal: true,
        extraType: 'bye',
        runsBatter: 0,
        runsExtra: 2,
        totalRuns: 2,
      }),
      makeBall({
        seq: 5,
        over: 1,
        ballInOver: 3,
        isLegal: true,
        runsBatter: 6,
        totalRuns: 6,
      }),
      makeBall({
        seq: 6,
        over: 1,
        ballInOver: 4,
        isLegal: true,
        isWicket: true,
        wicketType: 'bowled',
        dismissedPlayer: 'Rohit Sharma',
      }),
    ];

    const inn = buildInningsScorecard(1, baseMatch.teamA, baseMatch.teamB, balls, 5);
    expect(inn.runs).toBe(15); // 4 + 1 + 2 + 2 + 6 + 0
    expect(inn.wickets).toBe(1);
    expect(inn.legalBalls).toBe(4); // wide & no-ball excluded
    expect(inn.overs).toBe('0.4');
    expect(inn.extras).toEqual({ total: 4, wides: 1, noBalls: 1, byes: 2, legByes: 0 });
    expect(inn.bowlers[0].runsConceded).toBe(13); // byes excluded from bowler!
    expect(inn.bowlers[0].wickets).toBe(1);
    expect(inn.batters[0].runs).toBe(11); // 4 + 1 + 6
    expect(inn.batters[0].balls).toBe(5); // wide excluded from batter balls faced!
    expect(inn.batters[0].fours).toBe(1);
    expect(inn.batters[0].sixes).toBe(1);
    expect(inn.batters[0].isOut).toBe(true);
    expect(inn.fallOfWickets).toHaveLength(1);
    expect(inn.fallOfWickets[0].overs).toBe('0.4');
  });

  it('locks started over and opens next predictable over', () => {
    const balls = [makeBall({ seq: 1, over: 1, ballInOver: 1, runsBatter: 1, totalRuns: 1 })];
    const card = buildMatchScorecard({ ...baseMatch, lastSeq: 1 }, balls);
    expect(card.startedOver).toBe(1);
    expect(card.nextPredictableOver).toBe(2);
    expect(card.thisOver).toEqual(['1']);
  });
});
