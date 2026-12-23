import { config } from '../config.js';
import { getPool } from '../db/pool.js';
import {
  appendBallAndBroadcast,
  getLoopBalls,
  getMatchOrThrow,
  startNextLoop,
  startSecondInnings,
} from './ballService.js';
import { pubsub } from './pubsubService.js';
import type { BallRecord, ExtraType, MatchRecord, WicketType } from '../types.js';

const TEAM_A_BATTERS = [
  'Rohit Sharma',
  'Ishan Kishan',
  'Suryakumar Yadav',
  'Tilak Varma',
  'Hardik Pandya',
  'Tim David',
  'Nehal Wadhera',
  'Piyush Chawla',
  'Jasprit Bumrah',
  'Trent Boult',
  'Gerald Coetzee',
];

const TEAM_A_BOWLERS = [
  'Jasprit Bumrah',
  'Trent Boult',
  'Hardik Pandya',
  'Gerald Coetzee',
  'Piyush Chawla',
];

const TEAM_B_BATTERS = [
  'Virat Kohli',
  'Faf du Plessis',
  'Rajat Patidar',
  'Glenn Maxwell',
  'Cameron Green',
  'Dinesh Karthik',
  'Mahipal Lomror',
  'Lockie Ferguson',
  'Mohammed Siraj',
  'Yash Dayal',
  'Karn Sharma',
];

const TEAM_B_BOWLERS = [
  'Mohammed Siraj',
  'Lockie Ferguson',
  'Yash Dayal',
  'Glenn Maxwell',
  'Karn Sharma',
];

export type ForcedOutcome =
  | 'DOT'
  | 'SINGLE'
  | 'TWO'
  | 'THREE'
  | 'FOUR'
  | 'SIX'
  | 'WIDE'
  | 'NO_BALL'
  | 'BYE'
  | 'LEG_BYE'
  | 'WICKET';

interface CreaseState {
  striker: string;
  nonStriker: string;
  bowler: string;
}

/**
 * Derive exact striker, non-striker, next incoming batter, and current bowler
 * deterministically from the persisted balls of the current innings so simulation
 * survives server restarts and multi-instance leader handovers seamlessly.
 */
function deriveCreaseState(match: MatchRecord, loopBalls: BallRecord[]): CreaseState {
  const battingOrder = match.currentInnings === 1 ? TEAM_A_BATTERS : TEAM_B_BATTERS;
  const bowlingOrder = match.currentInnings === 1 ? TEAM_B_BOWLERS : TEAM_A_BOWLERS;
  const innBalls = loopBalls.filter((b) => b.innings === match.currentInnings);

  const dismissedSet = new Set<string>();
  const legalBallsCount = innBalls.filter((b) => b.isLegal).length;
  const overIndex = Math.floor(legalBallsCount / 6);
  const bowler = bowlingOrder[overIndex % bowlingOrder.length];

  if (innBalls.length === 0) {
    return {
      striker: battingOrder[0],
      nonStriker: battingOrder[1],
      bowler,
    };
  }

  let striker = battingOrder[0];
  let nonStriker = battingOrder[1];
  let nextIdx = 2;

  for (let i = 0; i < innBalls.length; i += 1) {
    const b = innBalls[i];
    striker = b.batsman;
    nonStriker = b.nonStriker;

    if (b.isWicket) {
      const outPlayer = b.dismissedPlayer || b.batsman;
      dismissedSet.add(outPlayer);
      while (nextIdx < battingOrder.length && dismissedSet.has(battingOrder[nextIdx])) {
        nextIdx += 1;
      }
      const replacement = battingOrder[nextIdx] || battingOrder[battingOrder.length - 1];
      nextIdx += 1;
      if (outPlayer === striker) {
        striker = replacement;
      } else {
        nonStriker = replacement;
      }
    } else if (b.extraType === 'none' || b.extraType === 'no_ball') {
      if (b.runsBatter % 2 === 1) {
        [striker, nonStriker] = [nonStriker, striker];
      }
    } else if (b.extraType === 'bye' || b.extraType === 'leg_bye') {
      if (b.runsExtra % 2 === 1) {
        [striker, nonStriker] = [nonStriker, striker];
      }
    }

    // End of over strike swap
    if (b.isLegal && b.ballInOver === 6) {
      [striker, nonStriker] = [nonStriker, striker];
    }
  }

  return { striker, nonStriker, bowler };
}

function rollDelivery(forced?: ForcedOutcome): {
  runsBatter: number;
  runsExtra: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: WicketType | null;
} {
  const wicketTypes: WicketType[] = [
    'caught',
    'bowled',
    'lbw',
    'caught_and_bowled',
    'stumped',
    'run_out',
  ];
  const pickWicket = () =>
    wicketTypes[Math.floor(Math.random() * wicketTypes.length)];

  if (forced) {
    switch (forced) {
      case 'DOT':
        return { runsBatter: 0, runsExtra: 0, extraType: 'none', isLegal: true, isWicket: false, wicketType: null };
      case 'SINGLE':
        return { runsBatter: 1, runsExtra: 0, extraType: 'none', isLegal: true, isWicket: false, wicketType: null };
      case 'TWO':
        return { runsBatter: 2, runsExtra: 0, extraType: 'none', isLegal: true, isWicket: false, wicketType: null };
      case 'THREE':
        return { runsBatter: 3, runsExtra: 0, extraType: 'none', isLegal: true, isWicket: false, wicketType: null };
      case 'FOUR':
        return { runsBatter: 4, runsExtra: 0, extraType: 'none', isLegal: true, isWicket: false, wicketType: null };
      case 'SIX':
        return { runsBatter: 6, runsExtra: 0, extraType: 'none', isLegal: true, isWicket: false, wicketType: null };
      case 'WIDE':
        return { runsBatter: 0, runsExtra: 1, extraType: 'wide', isLegal: false, isWicket: false, wicketType: null };
      case 'NO_BALL':
        return { runsBatter: 1, runsExtra: 1, extraType: 'no_ball', isLegal: false, isWicket: false, wicketType: null };
      case 'BYE':
        return { runsBatter: 0, runsExtra: 1, extraType: 'bye', isLegal: true, isWicket: false, wicketType: null };
      case 'LEG_BYE':
        return { runsBatter: 0, runsExtra: 1, extraType: 'leg_bye', isLegal: true, isWicket: false, wicketType: null };
      case 'WICKET':
        return { runsBatter: 0, runsExtra: 0, extraType: 'none', isLegal: true, isWicket: true, wicketType: pickWicket() };
    }
  }

  // Realistic T5/T20 attacking cricket weights
  const r = Math.random();
  if (r < 0.25) return rollDelivery('DOT');
  if (r < 0.54) return rollDelivery('SINGLE');
  if (r < 0.65) return rollDelivery('TWO');
  if (r < 0.67) return rollDelivery('THREE');
  if (r < 0.80) return rollDelivery('FOUR');
  if (r < 0.88) return rollDelivery('SIX');
  if (r < 0.92) return rollDelivery('WICKET');
  if (r < 0.955) return rollDelivery('WIDE');
  if (r < 0.975) return rollDelivery('NO_BALL');
  if (r < 0.99) return rollDelivery('LEG_BYE');
  return rollDelivery('BYE');
}

export async function simulateOneBall(
  matchId: string,
  forcedOutcome?: ForcedOutcome,
) {
  let match = await getMatchOrThrow(matchId);

  // If currently in innings break or completed, advance cleanly before bowling.
  if (match.status === 'innings_break') {
    match = await startSecondInnings(matchId);
  } else if (match.status === 'completed' || match.status === 'upcoming') {
    match = await startNextLoop(matchId);
  }

  const loopBalls = await getLoopBalls(match.id, match.loopNumber);
  const crease = deriveCreaseState(match, loopBalls);
  const delivery = rollDelivery(forcedOutcome);

  return appendBallAndBroadcast({
    matchId: match.id,
    batsman: crease.striker,
    nonStriker: crease.nonStriker,
    bowler: crease.bowler,
    runsBatter: delivery.runsBatter,
    runsExtra: delivery.runsExtra,
    extraType: delivery.extraType,
    isLegal: delivery.isLegal,
    isWicket: delivery.isWicket,
    wicketType: delivery.wicketType,
    dismissedPlayer: delivery.isWicket ? crease.striker : null,
  });
}

export async function setSimulatorPaused(
  matchId: string,
  paused: boolean,
): Promise<MatchRecord> {
  const pool = getPool();
  const res = await pool.query(
    `UPDATE matches SET sim_paused = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
    [paused, matchId],
  );
  if (!res.rowCount || res.rowCount === 0) {
    throw new Error('Match not found');
  }
  const row = res.rows[0];
  return {
    id: String(row.id),
    title: String(row.title),
    shortTitle: String(row.short_title),
    teamA: String(row.team_a),
    teamB: String(row.team_b),
    teamAShort: String(row.team_a_short),
    teamBShort: String(row.team_b_short),
    venue: String(row.venue),
    format: String(row.format),
    oversPerInnings: Number(row.overs_per_innings),
    status: row.status,
    loopNumber: Number(row.loop_number),
    currentInnings: Number(row.current_innings) as 1 | 2,
    target: row.target === null ? null : Number(row.target),
    lastSeq: Number(row.last_seq),
    resultText: row.result_text ? String(row.result_text) : null,
    isDemo: Boolean(row.is_demo),
    simPaused: Boolean(row.sim_paused),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

class MatchSimulatorRunner {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private nextAllowedAt = 0;

  start(): void {
    if (this.timer || !config.enableSimulator) return;
    console.log(
      `[simulator] Starting always-live 'demo' simulator (interval=${config.simIntervalMs}ms, overs=${config.demoOversPerInnings}).`,
    );

    const tick = async () => {
      if (this.running) return;
      this.running = true;
      try {
        // Distributed leader lock so 2+ API instances don't double-simulate!
        const isLeader = await pubsub.acquireLeaderLock(
          'krikbuzz:leader:simulator:demo',
          Math.max(config.simIntervalMs * 2, 5000),
        );
        if (!isLeader) return;

        if (Date.now() < this.nextAllowedAt) return;

        const match = await getMatchOrThrow('demo');
        if (match.simPaused) return;

        if (match.status === 'innings_break') {
          await startSecondInnings('demo');
          return;
        }
        if (match.status === 'completed') {
          await startNextLoop('demo');
          return;
        }

        const result = await simulateOneBall('demo');
        if (result.matchEnded) {
          this.nextAllowedAt = Date.now() + config.loopPauseMs;
        } else if (result.inningsEnded) {
          this.nextAllowedAt = Date.now() + config.inningsPauseMs;
        }
      } catch (err) {
        console.error('[simulator] Tick error:', err instanceof Error ? err.message : err);
      } finally {
        this.running = false;
      }
    };

    // Slight initial delay so server startup completes cleanly first
    this.timer = setInterval(() => void tick(), config.simIntervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export const simulator = new MatchSimulatorRunner();
