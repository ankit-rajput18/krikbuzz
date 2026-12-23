import type {
  BallRecord,
  ChatMessageRecord,
  ExtraType,
  InningsSummaryRecord,
  MatchRecord,
  MatchStatus,
  PredictionBucket,
  PredictionRecord,
  SafeUser,
  UserRole,
  WicketType,
} from '../types.js';

export function mapUserRow(row: Record<string, unknown>): SafeUser {
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    role: row.role as UserRole,
    createdAt: new Date(row.created_at as string | Date).toISOString(),
  };
}

export function mapMatchRow(row: Record<string, unknown>): MatchRecord {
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
    status: row.status as MatchStatus,
    loopNumber: Number(row.loop_number),
    currentInnings: Number(row.current_innings) as 1 | 2,
    target: row.target === null || row.target === undefined ? null : Number(row.target),
    lastSeq: Number(row.last_seq),
    resultText: row.result_text ? String(row.result_text) : null,
    isDemo: Boolean(row.is_demo),
    simPaused: Boolean(row.sim_paused),
    createdAt: new Date(row.created_at as string | Date).toISOString(),
    updatedAt: new Date(row.updated_at as string | Date).toISOString(),
  };
}

export function mapBallRow(row: Record<string, unknown>): BallRecord {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    loopNumber: Number(row.loop_number),
    seq: Number(row.seq),
    innings: Number(row.innings) as 1 | 2,
    over: Number(row.over_number),
    ballInOver: Number(row.ball_in_over),
    isLegal: Boolean(row.is_legal),
    battingTeam: String(row.batting_team),
    bowlingTeam: String(row.bowling_team),
    batsman: String(row.batsman),
    nonStriker: String(row.non_striker),
    bowler: String(row.bowler),
    runsBatter: Number(row.runs_batter),
    runsExtra: Number(row.runs_extra),
    totalRuns: Number(row.total_runs),
    extraType: row.extra_type as ExtraType,
    isWicket: Boolean(row.is_wicket),
    wicketType: row.wicket_type ? (String(row.wicket_type) as WicketType) : null,
    dismissedPlayer: row.dismissed_player ? String(row.dismissed_player) : null,
    commentary: row.commentary ? String(row.commentary) : null,
    commentarySource: row.commentary_source
      ? (String(row.commentary_source) as 'gemini' | 'fallback')
      : null,
    createdAt: new Date(row.created_at as string | Date).toISOString(),
  };
}

export function mapPredictionRow(row: Record<string, unknown>): PredictionRecord {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    loopNumber: Number(row.loop_number),
    userId: String(row.user_id),
    userName: row.user_name ? String(row.user_name) : undefined,
    innings: Number(row.innings) as 1 | 2,
    over: Number(row.over_number),
    bucket: row.bucket as PredictionBucket,
    actualRuns:
      row.actual_runs === null || row.actual_runs === undefined
        ? null
        : Number(row.actual_runs),
    actualBucket: row.actual_bucket ? (row.actual_bucket as PredictionBucket) : null,
    points:
      row.points === null || row.points === undefined ? null : Number(row.points),
    status: row.status as 'pending' | 'scored',
    createdAt: new Date(row.created_at as string | Date).toISOString(),
  };
}

export function mapChatRow(row: Record<string, unknown>): ChatMessageRecord {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    userId: String(row.user_id),
    userName: String(row.user_name),
    userRole: row.user_role as UserRole,
    text: String(row.text),
    createdAt: new Date(row.created_at as string | Date).toISOString(),
  };
}

export function mapSummaryRow(row: Record<string, unknown>): InningsSummaryRecord {
  const rawHighlights = row.highlights_json;
  const highlights = Array.isArray(rawHighlights)
    ? rawHighlights.map((h) => String(h))
    : typeof rawHighlights === 'string'
      ? (JSON.parse(rawHighlights) as string[])
      : [];

  return {
    id: String(row.id),
    matchId: String(row.match_id),
    loopNumber: Number(row.loop_number),
    innings: Number(row.innings) as 1 | 2,
    battingTeam: String(row.batting_team),
    bowlingTeam: String(row.bowling_team),
    totalRuns: Number(row.total_runs),
    totalWickets: Number(row.total_wickets),
    overs: String(row.overs),
    summaryText: String(row.summary_text),
    highlights,
    source: row.source as 'gemini' | 'fallback',
    createdAt: new Date(row.created_at as string | Date).toISOString(),
  };
}
