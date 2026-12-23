import type {
  BallRecord,
  BatterStats,
  BowlerStats,
  FallOfWicket,
  InningsScorecard,
  MatchRecord,
  MatchScorecard,
  OverSummary,
} from '../types.js';

export function formatOvers(legalBalls: number): string {
  const completed = Math.floor(legalBalls / 6);
  const remainder = legalBalls % 6;
  return `${completed}.${remainder}`;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculateRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return round2((runs / legalBalls) * 6);
}

export function formatBallBadge(ball: BallRecord): string {
  if (ball.isWicket) {
    return ball.totalRuns > 0 ? `W+${ball.totalRuns}` : 'W';
  }
  if (ball.extraType === 'wide') {
    return ball.runsExtra > 1 ? `${ball.runsExtra}Wd` : 'Wd';
  }
  if (ball.extraType === 'no_ball') {
    return ball.runsBatter > 0 ? `${ball.totalRuns}Nb` : 'Nb';
  }
  if (ball.extraType === 'bye') {
    return `${ball.runsExtra}B`;
  }
  if (ball.extraType === 'leg_bye') {
    return `${ball.runsExtra}Lb`;
  }
  return String(ball.runsBatter);
}

function formatDismissal(ball: BallRecord): string {
  switch (ball.wicketType) {
    case 'bowled':
      return `b ${ball.bowler}`;
    case 'caught':
      return `c field b ${ball.bowler}`;
    case 'lbw':
      return `lbw b ${ball.bowler}`;
    case 'stumped':
      return `st keeper b ${ball.bowler}`;
    case 'caught_and_bowled':
      return `c & b ${ball.bowler}`;
    case 'run_out':
      return 'run out';
    default:
      return `out b ${ball.bowler}`;
  }
}

export function buildInningsScorecard(
  innings: 1 | 2,
  battingTeam: string,
  bowlingTeam: string,
  balls: BallRecord[],
  oversPerInnings: number,
): InningsScorecard {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  const extras = { total: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0 };

  const batterOrder: string[] = [];
  const batterMap = new Map<string, BatterStats>();
  const ensureBatter = (name: string): BatterStats => {
    let b = batterMap.get(name);
    if (!b) {
      b = {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
        dismissal: null,
        onStrike: false,
      };
      batterMap.set(name, b);
      batterOrder.push(name);
    }
    return b;
  };

  const bowlerOrder: string[] = [];
  const bowlerMap = new Map<string, BowlerStats>();
  const ensureBowler = (name: string): BowlerStats => {
    let bw = bowlerMap.get(name);
    if (!bw) {
      bw = {
        name,
        legalBalls: 0,
        overs: '0.0',
        runsConceded: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
        economy: 0,
        isCurrent: false,
      };
      bowlerMap.set(name, bw);
      bowlerOrder.push(name);
    }
    return bw;
  };

  const fallOfWickets: FallOfWicket[] = [];
  const overMap = new Map<number, OverSummary>();

  let lastStrikerName: string | null = null;
  let lastNonStrikerName: string | null = null;
  let lastBowlerName: string | null = null;

  for (const ball of balls) {
    runs += ball.totalRuns;
    extras.total += ball.runsExtra;
    if (ball.extraType === 'wide') extras.wides += ball.runsExtra;
    if (ball.extraType === 'no_ball') extras.noBalls += ball.runsExtra;
    if (ball.extraType === 'bye') extras.byes += ball.runsExtra;
    if (ball.extraType === 'leg_bye') extras.legByes += ball.runsExtra;

    if (ball.isLegal) {
      legalBalls += 1;
    }

    const batter = ensureBatter(ball.batsman);
    ensureBatter(ball.nonStriker);
    batter.runs += ball.runsBatter;
    if (ball.extraType !== 'wide') {
      batter.balls += 1;
    }
    if (ball.runsBatter === 4) batter.fours += 1;
    if (ball.runsBatter === 6) batter.sixes += 1;
    batter.strikeRate =
      batter.balls > 0 ? round2((batter.runs / batter.balls) * 100) : 0;

    const bowler = ensureBowler(ball.bowler);
    if (ball.isLegal) {
      bowler.legalBalls += 1;
    }
    if (ball.extraType === 'wide') {
      bowler.wides += 1;
      bowler.runsConceded += ball.runsExtra;
    } else if (ball.extraType === 'no_ball') {
      bowler.noBalls += 1;
      bowler.runsConceded += ball.runsBatter + ball.runsExtra;
    } else if (ball.extraType === 'none') {
      bowler.runsConceded += ball.runsBatter;
    }
    // Byes & leg-byes do NOT count against the bowler's runs conceded.

    if (ball.isWicket) {
      wickets += 1;
      const outName = ball.dismissedPlayer || ball.batsman;
      const outBatter = ensureBatter(outName);
      outBatter.isOut = true;
      outBatter.dismissal = formatDismissal(ball);

      if (ball.wicketType !== 'run_out') {
        bowler.wickets += 1;
      }

      fallOfWickets.push({
        wicketNumber: wickets,
        runs,
        overs: formatOvers(legalBalls),
        player: outName,
        wicketType: ball.wicketType || 'out',
      });
    }

    bowler.overs = formatOvers(bowler.legalBalls);
    bowler.economy = calculateRunRate(bowler.runsConceded, bowler.legalBalls);

    let overSummary = overMap.get(ball.over);
    if (!overSummary) {
      overSummary = {
        innings,
        over: ball.over,
        runs: 0,
        wickets: 0,
        extras: 0,
        legalBalls: 0,
        completed: false,
        events: [],
        bowler: ball.bowler,
      };
      overMap.set(ball.over, overSummary);
    }
    overSummary.runs += ball.totalRuns;
    overSummary.extras += ball.runsExtra;
    if (ball.isWicket) overSummary.wickets += 1;
    if (ball.isLegal) overSummary.legalBalls += 1;
    if (overSummary.legalBalls >= 6) overSummary.completed = true;
    overSummary.events.push(formatBallBadge(ball));
    overSummary.bowler = ball.bowler;

    lastStrikerName = ball.batsman;
    lastNonStrikerName = ball.nonStriker;
    lastBowlerName = ball.bowler;
  }

  const batters = batterOrder.map((name) => {
    const b = batterMap.get(name)!;
    return {
      ...b,
      onStrike: name === lastStrikerName && !b.isOut,
    };
  });

  const bowlers = bowlerOrder.map((name) => {
    const bw = bowlerMap.get(name)!;
    return {
      ...bw,
      isCurrent: name === lastBowlerName,
    };
  });

  // Preserve reference for callers needing non-striker lookup
  void lastNonStrikerName;

  const overSummaries = Array.from(overMap.values()).sort((a, b) => a.over - b.over);
  const recentBalls = balls.slice(-12).map(formatBallBadge);
  const isCompleted = legalBalls >= oversPerInnings * 6 || wickets >= 10;

  return {
    innings,
    battingTeam,
    bowlingTeam,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(runs, legalBalls),
    extras,
    batters,
    bowlers,
    fallOfWickets,
    overSummaries,
    recentBalls,
    isCompleted,
  };
}

export function computePartnership(balls: BallRecord[]): { runs: number; balls: number } {
  let runs = 0;
  let count = 0;
  for (let i = balls.length - 1; i >= 0; i -= 1) {
    if (balls[i].isWicket) break;
    runs += balls[i].totalRuns;
    if (balls[i].extraType !== 'wide') count += 1;
  }
  return { runs, balls: count };
}

export function buildMatchScorecard(
  match: MatchRecord,
  loopBalls: BallRecord[],
): MatchScorecard {
  const ordered = [...loopBalls].sort((a, b) => a.seq - b.seq);
  const inn1Balls = ordered.filter((b) => b.innings === 1);
  const inn2Balls = ordered.filter((b) => b.innings === 2);

  const innings: InningsScorecard[] = [
    buildInningsScorecard(1, match.teamA, match.teamB, inn1Balls, match.oversPerInnings),
  ];

  if (match.currentInnings === 2 || inn2Balls.length > 0) {
    innings.push(
      buildInningsScorecard(2, match.teamB, match.teamA, inn2Balls, match.oversPerInnings),
    );
  }

  const activeInnings =
    innings.find((i) => i.innings === match.currentInnings) || innings[0];
  const activeBalls = match.currentInnings === 1 ? inn1Balls : inn2Balls;

  const startedOver = activeBalls.reduce((max, b) => Math.max(max, b.over), 0);
  const nextPredictableOver =
    match.status === 'completed' || match.status === 'innings_break'
      ? Math.min(match.oversPerInnings, startedOver + 1)
      : Math.min(match.oversPerInnings, startedOver + 1);

  // Determine current striker / non-striker / bowler
  const lastBall = activeBalls[activeBalls.length - 1];
  const notOutBatters = activeInnings.batters.filter((b) => !b.isOut);

  let striker = lastBall
    ? activeInnings.batters.find((b) => b.name === lastBall.batsman && !b.isOut) ||
      notOutBatters[0] ||
      null
    : null;
  let nonStriker = lastBall
    ? activeInnings.batters.find(
        (b) => b.name === lastBall.nonStriker && !b.isOut && b.name !== striker?.name,
      ) ||
      notOutBatters.find((b) => b.name !== striker?.name) ||
      null
    : null;
  const currentBowler = lastBall
    ? activeInnings.bowlers.find((bw) => bw.name === lastBall.bowler) || null
    : null;

  const thisOverSummary =
    activeInnings.overSummaries[activeInnings.overSummaries.length - 1];
  const thisOver = thisOverSummary ? thisOverSummary.events : [];

  const target =
    match.currentInnings === 2
      ? match.target ?? innings[0].runs + 1
      : null;

  let requiredRuns: number | null = null;
  let ballsRemaining: number | null = null;
  let requiredRunRate: number | null = null;

  if (target !== null) {
    requiredRuns = Math.max(0, target - activeInnings.runs);
    ballsRemaining = Math.max(0, match.oversPerInnings * 6 - activeInnings.legalBalls);
    requiredRunRate =
      ballsRemaining > 0 ? calculateRunRate(requiredRuns, ballsRemaining) : 0;
  }

  return {
    matchId: match.id,
    loopNumber: match.loopNumber,
    status: match.status,
    oversPerInnings: match.oversPerInnings,
    currentInnings: match.currentInnings,
    startedOver,
    nextPredictableOver,
    runs: activeInnings.runs,
    wickets: activeInnings.wickets,
    legalBalls: activeInnings.legalBalls,
    overs: activeInnings.overs,
    runRate: activeInnings.runRate,
    target,
    requiredRuns,
    ballsRemaining,
    requiredRunRate,
    battingTeam: activeInnings.battingTeam,
    bowlingTeam: activeInnings.bowlingTeam,
    striker,
    nonStriker,
    currentBowler,
    thisOver,
    partnership: computePartnership(activeBalls),
    lastSeq: match.lastSeq,
    resultText: match.resultText,
    innings,
  };
}
