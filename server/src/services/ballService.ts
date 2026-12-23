import crypto from 'node:crypto';
import { getPool } from '../db/pool.js';
import { mapBallRow, mapMatchRow, mapSummaryRow } from '../db/mappers.js';
import { HttpError } from './authService.js';
import { buildMatchScorecard } from './scorecardService.js';
import { getLeaderboard, scoreCompletedOver } from './predictionService.js';
import {
  buildMatchFacts,
  generateBallCommentary,
  generateInningsSummary,
  type MatchFacts,
} from './aiService.js';
import { pubsub } from './pubsubService.js';
import type {
  BallRecord,
  ExtraType,
  InningsSummaryRecord,
  MatchRecord,
  MatchScorecard,
  WicketType,
} from '../types.js';

export interface AppendBallInput {
  matchId: string;
  batsman: string;
  nonStriker: string;
  bowler: string;
  runsBatter: number;
  runsExtra: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: WicketType | null;
  dismissedPlayer: string | null;
}

export async function listMatches(): Promise<
  Array<MatchRecord & { scorecard: MatchScorecard }>
> {
  const pool = getPool();
  const res = await pool.query(
    `SELECT * FROM matches ORDER BY is_demo DESC, created_at ASC`,
  );
  const matches = res.rows.map(mapMatchRow);

  const enriched = await Promise.all(
    matches.map(async (match) => {
      const ballsRes = await pool.query(
        `SELECT * FROM balls
         WHERE match_id = $1 AND loop_number = $2
         ORDER BY seq ASC`,
        [match.id, match.loopNumber],
      );
      const loopBalls = ballsRes.rows.map(mapBallRow);
      return {
        ...match,
        scorecard: buildMatchScorecard(match, loopBalls),
      };
    }),
  );

  return enriched;
}

export async function getMatchOrThrow(matchId: string): Promise<MatchRecord> {
  const res = await getPool().query('SELECT * FROM matches WHERE id = $1', [matchId]);
  if (!res.rowCount || res.rowCount === 0) {
    throw new HttpError(404, 'Match not found', 'MATCH_NOT_FOUND');
  }
  return mapMatchRow(res.rows[0]);
}

export async function getLoopBalls(
  matchId: string,
  loopNumber: number,
): Promise<BallRecord[]> {
  const res = await getPool().query(
    `SELECT * FROM balls
     WHERE match_id = $1 AND loop_number = $2
     ORDER BY seq ASC`,
    [matchId, loopNumber],
  );
  return res.rows.map(mapBallRow);
}

export async function getBallsSince(
  matchId: string,
  sinceSeq: number,
): Promise<{ balls: BallRecord[]; latestSeq: number }> {
  const match = await getMatchOrThrow(matchId);
  const res = await getPool().query(
    `SELECT * FROM balls
     WHERE match_id = $1 AND seq > $2
     ORDER BY seq ASC`,
    [matchId, sinceSeq],
  );
  const balls = res.rows.map(mapBallRow);
  const latestSeq =
    balls.length > 0 ? balls[balls.length - 1].seq : match.lastSeq;
  return { balls, latestSeq };
}

export async function getMatchScorecardAndFacts(matchId: string): Promise<{
  match: MatchRecord;
  scorecard: MatchScorecard;
  loopBalls: BallRecord[];
  facts: MatchFacts;
}> {
  const match = await getMatchOrThrow(matchId);
  const loopBalls = await getLoopBalls(match.id, match.loopNumber);
  const scorecard = buildMatchScorecard(match, loopBalls);
  const facts = buildMatchFacts(match, scorecard, loopBalls);
  return { match, scorecard, loopBalls, facts };
}

export async function getInningsSummaries(
  matchId: string,
): Promise<InningsSummaryRecord[]> {
  const res = await getPool().query(
    `SELECT * FROM innings_summaries
     WHERE match_id = $1
     ORDER BY loop_number DESC, innings DESC
     LIMIT 20`,
    [matchId],
  );
  return res.rows.map(mapSummaryRow);
}

export async function appendBallAndBroadcast(
  input: AppendBallInput,
): Promise<{
  ball: BallRecord;
  scorecard: MatchScorecard;
  match: MatchRecord;
  overCompleted: boolean;
  inningsEnded: boolean;
  matchEnded: boolean;
}> {
  const pool = getPool();
  const client = await pool.connect();

  let committedBall!: BallRecord;
  let committedMatch!: MatchRecord;
  let committedScorecard!: MatchScorecard;
  let overCompleted = false;
  let scoredOverNumber = 0;
  let scoredOverRuns = 0;
  let scoredInnings: 1 | 2 = 1;
  let inningsEnded = false;
  let endedInningsScorecard = null;
  let matchEnded = false;
  let scoredResult: { scoredCount: number; actualBucket: '0-5' | '6-10' | '11+' } | null =
    null;
  let leaderboardAfterOver = null;

  try {
    await client.query('BEGIN');

    // Lock match row so concurrent writers can NEVER produce duplicate/out-of-order seq.
    const matchRes = await client.query(
      'SELECT * FROM matches WHERE id = $1 FOR UPDATE',
      [input.matchId],
    );
    if (!matchRes.rowCount || matchRes.rowCount === 0) {
      throw new HttpError(404, 'Match not found', 'MATCH_NOT_FOUND');
    }
    const match = mapMatchRow(matchRes.rows[0]);

    const prevBallsRes = await client.query(
      `SELECT * FROM balls
       WHERE match_id = $1 AND loop_number = $2
       ORDER BY seq ASC`,
      [match.id, match.loopNumber],
    );
    const prevLoopBalls = prevBallsRes.rows.map(mapBallRow);
    const innBalls = prevLoopBalls.filter((b) => b.innings === match.currentInnings);

    const prevLegalBalls = innBalls.filter((b) => b.isLegal).length;
    const over = Math.floor(prevLegalBalls / 6) + 1;
    const ballInOver = input.isLegal ? (prevLegalBalls % 6) + 1 : prevLegalBalls % 6;

    const battingTeam = match.currentInnings === 1 ? match.teamA : match.teamB;
    const bowlingTeam = match.currentInnings === 1 ? match.teamB : match.teamA;
    const nextSeq = match.lastSeq + 1;
    const totalRuns = input.runsBatter + input.runsExtra;

    const insertedRes = await client.query(
      `INSERT INTO balls (
         id, match_id, loop_number, seq, innings, over_number, ball_in_over, is_legal,
         batting_team, bowling_team, batsman, non_striker, bowler,
         runs_batter, runs_extra, total_runs, extra_type,
         is_wicket, wicket_type, dismissed_player
       ) VALUES (
         $1,$2,$3,$4,$5,$6,$7,$8,
         $9,$10,$11,$12,$13,
         $14,$15,$16,$17,
         $18,$19,$20
       ) RETURNING *`,
      [
        crypto.randomUUID(),
        match.id,
        match.loopNumber,
        nextSeq,
        match.currentInnings,
        over,
        ballInOver,
        input.isLegal,
        battingTeam,
        bowlingTeam,
        input.batsman,
        input.nonStriker,
        input.bowler,
        input.runsBatter,
        input.runsExtra,
        totalRuns,
        input.extraType,
        input.isWicket,
        input.wicketType,
        input.dismissedPlayer,
      ],
    );

    committedBall = mapBallRow(insertedRes.rows[0]);
    const allLoopBalls = [...prevLoopBalls, committedBall];
    const currentInnBalls = allLoopBalls.filter((b) => b.innings === match.currentInnings);

    const innLegalBalls = currentInnBalls.filter((b) => b.isLegal).length;
    const innRuns = currentInnBalls.reduce((sum, b) => sum + b.totalRuns, 0);
    const innWickets = currentInnBalls.filter((b) => b.isWicket).length;

    const maxLegalBalls = match.oversPerInnings * 6;
    const overBalls = currentInnBalls.filter((b) => b.over === over);
    const overLegalCount = overBalls.filter((b) => b.isLegal).length;

    // Score predictions when the over finishes (6 legal balls or innings ends inside the over)
    const inningsQuotaComplete = innLegalBalls >= maxLegalBalls || innWickets >= 10;
    const targetChased =
      match.currentInnings === 2 &&
      match.target !== null &&
      innRuns >= match.target;

    if ((input.isLegal && overLegalCount === 6) || inningsQuotaComplete || targetChased) {
      overCompleted = true;
      scoredInnings = match.currentInnings;
      scoredOverNumber = over;
      scoredOverRuns = overBalls.reduce((sum, b) => sum + b.totalRuns, 0);
      scoredResult = await scoreCompletedOver(client, {
        matchId: match.id,
        loopNumber: match.loopNumber,
        innings: match.currentInnings,
        over,
        actualRuns: scoredOverRuns,
      });
      if (scoredResult.scoredCount > 0) {
        leaderboardAfterOver = await getLeaderboard(match.id, client);
      }
    }

    let nextStatus = match.status;
    let nextInnings = match.currentInnings;
    let nextTarget = match.target;
    let nextResultText = match.resultText;

    if (match.currentInnings === 1 && inningsQuotaComplete) {
      inningsEnded = true;
      nextStatus = 'innings_break';
      nextTarget = innRuns + 1;
    } else if (match.currentInnings === 2 && (targetChased || inningsQuotaComplete)) {
      inningsEnded = true;
      matchEnded = true;
      nextStatus = 'completed';
      const target = match.target ?? 1;
      if (innRuns >= target) {
        const wktsLeft = Math.max(0, 10 - innWickets);
        nextResultText = `${match.teamB} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`;
      } else if (innRuns === target - 1) {
        nextResultText = 'Match tied!';
      } else {
        const margin = target - 1 - innRuns;
        nextResultText = `${match.teamA} won by ${margin} run${margin === 1 ? '' : 's'}`;
      }
    } else {
      nextStatus = 'live';
    }

    const updatedMatchRes = await client.query(
      `UPDATE matches
       SET last_seq = $1, status = $2, current_innings = $3, target = $4,
           result_text = $5, updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [nextSeq, nextStatus, nextInnings, nextTarget, nextResultText, match.id],
    );
    committedMatch = mapMatchRow(updatedMatchRes.rows[0]);
    committedScorecard = buildMatchScorecard(committedMatch, allLoopBalls);

    if (inningsEnded) {
      endedInningsScorecard =
        committedScorecard.innings.find((i) => i.innings === match.currentInnings) ||
        null;
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  // Broadcast BALL immediately — NEVER blocked by LLM latency!
  await pubsub.publish(committedMatch.id, {
    type: 'ball',
    matchId: committedMatch.id,
    seq: committedBall.seq,
    ball: committedBall,
    scorecard: committedScorecard,
    loopNumber: committedBall.loopNumber,
    innings: committedBall.innings,
    over: committedBall.over,
    ballInOver: committedBall.ballInOver,
    isLegal: committedBall.isLegal,
    runsBatter: committedBall.runsBatter,
    runsExtra: committedBall.runsExtra,
    totalRuns: committedBall.totalRuns,
    extraType: committedBall.extraType,
    isWicket: committedBall.isWicket,
    wicketType: committedBall.wicketType,
    batsman: committedBall.batsman,
    bowler: committedBall.bowler,
    commentary: committedBall.commentary,
  });

  if (overCompleted && scoredResult) {
    const lb = leaderboardAfterOver ?? (await getLeaderboard(committedMatch.id));
    await pubsub.publish(committedMatch.id, {
      type: 'leaderboard',
      matchId: committedMatch.id,
      innings: scoredInnings,
      scoredOver: scoredOverNumber,
      actualRuns: scoredOverRuns,
      actualBucket: scoredResult.actualBucket,
      leaderboard: lb,
    });
  }

  if (inningsEnded || matchEnded) {
    await pubsub.publish(committedMatch.id, {
      type: 'match_state',
      matchId: committedMatch.id,
      status: committedMatch.status,
      loopNumber: committedMatch.loopNumber,
      currentInnings: committedMatch.currentInnings,
      resultText: committedMatch.resultText,
      scorecard: committedScorecard,
    });
  }

  // Fire-and-forget async AI commentary (never blocks live fan-out!)
  const useGeminiCommentary = committedBall.isLegal && committedBall.ballInOver === 6;
  void generateBallCommentary(committedBall, committedScorecard, useGeminiCommentary)
    .then(async ({ text, source }) => {
      await getPool().query(
        `UPDATE balls SET commentary = $1, commentary_source = $2 WHERE id = $3`,
        [text, source, committedBall.id],
      );
      await pubsub.publish(committedMatch.id, {
        type: 'commentary',
        matchId: committedMatch.id,
        seq: committedBall.seq,
        commentary: text,
        commentarySource: source,
      });
    })
    .catch((err) => {
      console.warn('[ballService] Async commentary update failed:', err);
    });

  // Fire-and-forget G2 AI Innings Summary (3 highlights)
  if (inningsEnded && endedInningsScorecard) {
    const innCopy = endedInningsScorecard;
    const matchId = committedMatch.id;
    const loopNumber = committedMatch.loopNumber;
    void generateInningsSummary(innCopy)
      .then(async ({ summaryText, highlights, source }) => {
        const res = await getPool().query(
          `INSERT INTO innings_summaries (
             id, match_id, loop_number, innings, batting_team, bowling_team,
             total_runs, total_wickets, overs, summary_text, highlights_json, source
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
           ON CONFLICT (match_id, loop_number, innings) DO UPDATE
           SET summary_text = EXCLUDED.summary_text,
               highlights_json = EXCLUDED.highlights_json,
               source = EXCLUDED.source
           RETURNING *`,
          [
            crypto.randomUUID(),
            matchId,
            loopNumber,
            innCopy.innings,
            innCopy.battingTeam,
            innCopy.bowlingTeam,
            innCopy.runs,
            innCopy.wickets,
            innCopy.overs,
            summaryText,
            JSON.stringify(highlights),
            source,
          ],
        );
        await pubsub.publish(matchId, {
          type: 'summary',
          matchId,
          summary: mapSummaryRow(res.rows[0]),
        });
      })
      .catch((err) => {
        console.warn('[ballService] Async innings summary failed:', err);
      });
  }

  return {
    ball: committedBall,
    scorecard: committedScorecard,
    match: committedMatch,
    overCompleted,
    inningsEnded,
    matchEnded,
  };
}

export async function startSecondInnings(matchId: string): Promise<MatchRecord> {
  const pool = getPool();
  const res = await pool.query(
    `UPDATE matches
     SET status = 'live', current_innings = 2, updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [matchId],
  );
  const match = mapMatchRow(res.rows[0]);
  const loopBalls = await getLoopBalls(match.id, match.loopNumber);
  const scorecard = buildMatchScorecard(match, loopBalls);
  await pubsub.publish(match.id, {
    type: 'match_state',
    matchId: match.id,
    status: match.status,
    loopNumber: match.loopNumber,
    currentInnings: match.currentInnings,
    resultText: match.resultText,
    scorecard,
  });
  return match;
}

export async function startNextLoop(matchId: string): Promise<MatchRecord> {
  const pool = getPool();
  // Archive previous loop implicitly by incrementing loop_number while keeping seq strictly monotonic!
  const res = await pool.query(
    `UPDATE matches
     SET loop_number = loop_number + 1,
         status = 'live',
         current_innings = 1,
         target = NULL,
         result_text = NULL,
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [matchId],
  );
  const match = mapMatchRow(res.rows[0]);
  const scorecard = buildMatchScorecard(match, []);
  await pubsub.publish(match.id, {
    type: 'match_state',
    matchId: match.id,
    status: match.status,
    loopNumber: match.loopNumber,
    currentInnings: match.currentInnings,
    resultText: match.resultText,
    scorecard,
  });
  return match;
}
