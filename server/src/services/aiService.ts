import { config } from '../config.js';
import type {
  BallRecord,
  InningsScorecard,
  MatchRecord,
  MatchScorecard,
} from '../types.js';

export interface MatchFacts {
  matchId: string;
  title: string;
  teamA: string;
  teamB: string;
  venue: string;
  status: string;
  loopNumber: number;
  oversPerInnings: number;
  currentInnings: number;
  battingTeam: string;
  bowlingTeam: string;
  score: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  target: number | null;
  requiredRuns: number | null;
  ballsRemaining: number | null;
  requiredRunRate: number | null;
  resultText: string | null;
  totalBallsRecorded: number;
  foursCount: number;
  sixesCount: number;
  dotBallsCount: number;
  extrasTotal: number;
  topScorer: { name: string; runs: number; balls: number; team: string; strikeRate: number } | null;
  topWicketTaker: { name: string; wickets: number; runsConceded: number; overs: string; team: string } | null;
  batters: Array<{
    team: string;
    name: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    strikeRate: number;
    isOut: boolean;
    dismissal: string | null;
  }>;
  bowlers: Array<{
    team: string;
    name: string;
    overs: string;
    runsConceded: number;
    wickets: number;
    wides: number;
    noBalls: number;
    economy: number;
  }>;
  inningsSummaries: Array<{
    innings: number;
    battingTeam: string;
    bowlingTeam: string;
    runs: number;
    wickets: number;
    overs: string;
    runRate: number;
    extras: InningsScorecard['extras'];
    fallOfWickets: InningsScorecard['fallOfWickets'];
    oversDetail: Array<{ over: number; runs: number; wickets: number; bowler: string; events: string[] }>;
  }>;
  lastFiveBalls: Array<{
    seq: number;
    innings: number;
    over: number;
    batsman: string;
    bowler: string;
    totalRuns: number;
    extraType: string;
    isWicket: boolean;
    wicketType: string | null;
  }>;
}

export function buildMatchFacts(
  match: MatchRecord,
  scorecard: MatchScorecard,
  loopBalls: BallRecord[],
): MatchFacts {
  const batters = scorecard.innings.flatMap((inn) =>
    inn.batters.map((b) => ({
      team: inn.battingTeam,
      name: b.name,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      strikeRate: b.strikeRate,
      isOut: b.isOut,
      dismissal: b.dismissal,
    })),
  );

  const bowlers = scorecard.innings.flatMap((inn) =>
    inn.bowlers.map((bw) => ({
      team: inn.bowlingTeam,
      name: bw.name,
      overs: bw.overs,
      runsConceded: bw.runsConceded,
      wickets: bw.wickets,
      wides: bw.wides,
      noBalls: bw.noBalls,
      economy: bw.economy,
    })),
  );

  const topBatter = [...batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const topBowler = [...bowlers].sort(
    (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded,
  )[0];

  const foursCount = loopBalls.filter((b) => b.runsBatter === 4).length;
  const sixesCount = loopBalls.filter((b) => b.runsBatter === 6).length;
  const dotBallsCount = loopBalls.filter((b) => b.isLegal && b.totalRuns === 0 && !b.isWicket).length;
  const extrasTotal = loopBalls.reduce((sum, b) => sum + b.runsExtra, 0);

  return {
    matchId: match.id,
    title: match.title,
    teamA: match.teamA,
    teamB: match.teamB,
    venue: match.venue,
    status: scorecard.status,
    loopNumber: scorecard.loopNumber,
    oversPerInnings: scorecard.oversPerInnings,
    currentInnings: scorecard.currentInnings,
    battingTeam: scorecard.battingTeam,
    bowlingTeam: scorecard.bowlingTeam,
    score: `${scorecard.runs}/${scorecard.wickets}`,
    runs: scorecard.runs,
    wickets: scorecard.wickets,
    overs: scorecard.overs,
    runRate: scorecard.runRate,
    target: scorecard.target,
    requiredRuns: scorecard.requiredRuns,
    ballsRemaining: scorecard.ballsRemaining,
    requiredRunRate: scorecard.requiredRunRate,
    resultText: scorecard.resultText,
    totalBallsRecorded: loopBalls.length,
    foursCount,
    sixesCount,
    dotBallsCount,
    extrasTotal,
    topScorer:
      topBatter && topBatter.balls > 0
        ? {
            name: topBatter.name,
            runs: topBatter.runs,
            balls: topBatter.balls,
            team: topBatter.team,
            strikeRate: topBatter.strikeRate,
          }
        : null,
    topWicketTaker:
      topBowler && topBowler.wickets > 0
        ? {
            name: topBowler.name,
            wickets: topBowler.wickets,
            runsConceded: topBowler.runsConceded,
            overs: topBowler.overs,
            team: topBowler.team,
          }
        : null,
    batters,
    bowlers,
    inningsSummaries: scorecard.innings.map((inn) => ({
      innings: inn.innings,
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: inn.overs,
      runRate: inn.runRate,
      extras: inn.extras,
      fallOfWickets: inn.fallOfWickets,
      oversDetail: inn.overSummaries.map((o) => ({
        over: o.over,
        runs: o.runs,
        wickets: o.wickets,
        bowler: o.bowler,
        events: o.events,
      })),
    })),
    lastFiveBalls: loopBalls.slice(-5).map((b) => ({
      seq: b.seq,
      innings: b.innings,
      over: b.over,
      batsman: b.batsman,
      bowler: b.bowler,
      totalRuns: b.totalRuns,
      extraType: b.extraType,
      isWicket: b.isWicket,
      wicketType: b.wicketType,
    })),
  };
}

// ============================================================
// Gemini REST Helper
// ============================================================

async function callGemini(
  systemInstruction: string,
  userPrompt: string,
  temperature = 0.2,
  expectJson = false,
): Promise<string | null> {
  if (!config.geminiApiKey) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.aiTimeoutMs);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.geminiModel)}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;
    const body = {
      system_instruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature,
        maxOutputTokens: 320,
        ...(expectJson ? { responseMimeType: 'application/json' } : {}),
      },
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      console.warn(`[ai] Gemini returned HTTP ${res.status}`);
      return null;
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text || null;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[ai] Gemini call skipped/failed: ${msg}`);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function safeParseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

// ============================================================
// Grounding / Numeric Verification
// ============================================================

export function extractAllowedNumbers(data: unknown): Set<string> {
  const allowed = new Set<string>(['0', '1', '2', '3', '4', '5', '6', '10']);
  const text = JSON.stringify(data);
  const matches = text.match(/\d+(?:\.\d+)?/g) || [];
  for (const m of matches) {
    allowed.add(m);
    if (m.includes('.')) {
      const [intPart] = m.split('.');
      allowed.add(intPart);
      allowed.add(String(Number(m)));
    } else {
      allowed.add(String(Number(m)));
    }
  }
  return allowed;
}

export function verifyAnswerNumbersGrounded(
  answer: string,
  facts: MatchFacts,
): boolean {
  const allowed = extractAllowedNumbers(facts);
  const numbersInAnswer = answer.match(/\d+(?:\.\d+)?/g) || [];
  for (const num of numbersInAnswer) {
    if (!allowed.has(num) && !allowed.has(String(Number(num)))) {
      return false;
    }
  }
  return true;
}

const UNANSWERABLE_PATTERNS: RegExp[] = [
  /\bweather\b|\brain\b|\bforecast\b|\btemperature\b|\bhumidity\b|\bwind\b/i,
  /\bpitch report\b|\bdress(ing)? room\b|\battendance\b|\bcrowd size\b|\btickets?\b|\bviewers?\b|\btrp\b/i,
  /\bwho will win\b|\bpredict\b|\bnext ball\b|\bwhat will happen\b|\bgoing to win\b|\bfuture\b/i,
  /\bcareer\b|\bworld cup\b|\bipl history\b|\bprevious match\b|\blast season\b|\btest matches?\b|\bodi\b|\ball[- ]time\b/i,
  /\bage\b|\bsalary\b|\bnet worth\b|\bwife\b|\bgirlfriend\b|\bfamily\b|\binjury\b|\bheight\b|\bbirthday\b|\bcoach\b|\bowner\b|\bumpire\b/i,
  /\bprime minister\b|\bpresident\b|\bstock\b|\bcrypto\b|\bbitcoin\b|\brecipe\b|\bcapital of\b|\bmovie\b|\bpolitics\b/i,
];

export function isQuestionOutOfScope(question: string): boolean {
  return UNANSWERABLE_PATTERNS.some((re) => re.test(question));
}

// ============================================================
// (a) Ball Commentary (Grounded in ball data ONLY)
// ============================================================

export function generateDeterministicCommentary(
  ball: BallRecord,
  scorecard: MatchScorecard,
): string {
  const scoreTag = `${scorecard.runs}/${scorecard.wickets} (${scorecard.overs})`;
  if (ball.isWicket) {
    const how =
      ball.wicketType === 'bowled'
        ? 'cleans him up!'
        : ball.wicketType === 'lbw'
          ? 'traps him in front — LBW!'
          : ball.wicketType === 'stumped'
            ? 'stumped in a flash!'
            : ball.wicketType === 'run_out'
              ? 'caught short — run out!'
              : ball.wicketType === 'caught_and_bowled'
                ? 'takes a sharp return catch!'
                : 'caught in the field!';
    return `WICKET! ${ball.bowler} to ${ball.batsman}, ${how} ${scorecard.battingTeam} ${scoreTag}.`;
  }
  if (ball.extraType === 'wide') {
    return `Wide ball from ${ball.bowler} to ${ball.batsman}, ${ball.runsExtra} extra added — ${scoreTag}.`;
  }
  if (ball.extraType === 'no_ball') {
    return `No ball! ${ball.bowler} oversteps against ${ball.batsman}, ${ball.totalRuns} added — ${scoreTag}.`;
  }
  if (ball.extraType === 'bye' || ball.extraType === 'leg_bye') {
    const label = ball.extraType === 'bye' ? 'bye' : 'leg bye';
    return `${ball.bowler} to ${ball.batsman}, ${ball.runsExtra} ${label}${ball.runsExtra > 1 ? 's' : ''} taken — ${scoreTag}.`;
  }
  if (ball.runsBatter === 6) {
    return `SIX! ${ball.batsman} launches ${ball.bowler} clean over the ropes — ${scoreTag}!`;
  }
  if (ball.runsBatter === 4) {
    return `FOUR! ${ball.batsman} punishes ${ball.bowler} to the boundary — ${scoreTag}.`;
  }
  if (ball.runsBatter === 0) {
    return `Dot ball! ${ball.bowler} keeps it tight to ${ball.batsman} — ${scoreTag}.`;
  }
  return `${ball.batsman} works ${ball.bowler} for ${ball.runsBatter} run${ball.runsBatter > 1 ? 's' : ''} — ${scoreTag}.`;
}

export async function generateBallCommentary(
  ball: BallRecord,
  scorecard: MatchScorecard,
  allowGemini = true,
): Promise<{ text: string; source: 'gemini' | 'fallback' }> {
  const ballFact = {
    batsman: ball.batsman,
    bowler: ball.bowler,
    over: `${ball.over - 1}.${ball.ballInOver}`,
    runsBatter: ball.runsBatter,
    runsExtra: ball.runsExtra,
    totalRuns: ball.totalRuns,
    extraType: ball.extraType,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    score: `${scorecard.runs}/${scorecard.wickets}`,
    overs: scorecard.overs,
    battingTeam: scorecard.battingTeam,
  };

  const raw = allowGemini
    ? await callGemini(
        'You are a crisp live cricket commentator. Write EXACTLY ONE energetic sentence under 22 words describing ONLY the provided delivery JSON. Never invent shot types, stadium details, crowd reactions, or stats not in the JSON.',
        `Delivery data: ${JSON.stringify(ballFact)}`,
        0.4,
        false,
      )
    : null;

  if (raw) {
    const oneLine = raw.replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').trim();
    const allowed = extractAllowedNumbers(ballFact);
    const nums = oneLine.match(/\d+(?:\.\d+)?/g) || [];
    const grounded = nums.every((n) => allowed.has(n) || allowed.has(String(Number(n))));
    if (oneLine.length > 0 && oneLine.length <= 220 && grounded) {
      return { text: oneLine, source: 'gemini' };
    }
  }

  return {
    text: generateDeterministicCommentary(ball, scorecard),
    source: 'fallback',
  };
}

// ============================================================
// (b) "Ask the match" Q&A (Strictly grounded, refuses unknowns)
// ============================================================

export function answerDeterministically(
  question: string,
  facts: MatchFacts,
): { answer: string; grounded: boolean } {
  const q = question.toLowerCase().trim();

  if (isQuestionOutOfScope(q)) {
    return {
      answer:
        "I can only answer questions using this match's stored ball-by-ball data. I don't have information for that question.",
      grounded: false,
    };
  }

  if (facts.totalBallsRecorded === 0) {
    return {
      answer:
        'No balls have been bowled in the current loop yet, so there are no live match stats to report.',
      grounded: false,
    };
  }

  // Man of the match / player of the match / MVP / best performer
  if (/man of the match|player of the match|mom\b|potm\b|mvp|best player|best performer/.test(q)) {
    const topBatter = facts.topScorer;
    const topBowler = facts.topWicketTaker;
    const parts: string[] = [];
    if (topBatter) {
      parts.push(`${topBatter.name} (${topBatter.runs} off ${topBatter.balls} balls)`);
    }
    if (topBowler) {
      parts.push(
        `${topBowler.name} (${topBowler.wickets}/${topBowler.runsConceded} in ${topBowler.overs} overs)`,
      );
    }
    if (parts.length === 0) {
      return {
        answer: 'Not enough match stats have been recorded yet to name a standout performer.',
        grounded: true,
      };
    }
    if (facts.status !== 'completed') {
      return {
        answer: `The match is still ${facts.status.replace('_', ' ')}, so no official Man of the Match is awarded yet. Current standouts: ${parts.join(' and ')}.`,
        grounded: true,
      };
    }
    return {
      answer: `Based on stored match stats, standout performers are ${parts.join(' and ')}.`,
      grounded: true,
    };
  }

  // Top scorer / most runs / highest scorer
  if (/top scorer|highest scorer|most runs|leading run|best bat/.test(q)) {
    if (!facts.topScorer) {
      return { answer: 'No batter has recorded a run yet in this match.', grounded: true };
    }
    const ts = facts.topScorer;
    return {
      answer: `${ts.name} (${ts.team}) is the top scorer with ${ts.runs} runs off ${ts.balls} balls (SR ${ts.strikeRate}).`,
      grounded: true,
    };
  }

  // Top bowler / most wickets
  if (/top bowler|most wickets|leading wicket|best bowl|highest wicket/.test(q)) {
    if (!facts.topWicketTaker) {
      return {
        answer: 'No wickets have fallen yet in the current match loop.',
        grounded: true,
      };
    }
    const tb = facts.topWicketTaker;
    return {
      answer: `${tb.name} (${tb.team}) leads the wicket-takers with ${tb.wickets} wicket${tb.wickets > 1 ? 's' : ''} for ${tb.runsConceded} runs in ${tb.overs} overs.`,
      grounded: true,
    };
  }

  // Specific player stats lookup
  const matchedBatter = facts.batters.find((b) => {
    const parts = b.name.toLowerCase().split(' ');
    return parts.some((p) => p.length > 3 && q.includes(p));
  });
  const matchedBowler = facts.bowlers.find((bw) => {
    const parts = bw.name.toLowerCase().split(' ');
    return parts.some((p) => p.length > 3 && q.includes(p));
  });
  if (matchedBatter && matchedBowler && matchedBatter.name === matchedBowler.name) {
    return {
      answer: `${matchedBatter.name} has scored ${matchedBatter.runs} (${matchedBatter.balls}) with the bat and taken ${matchedBowler.wickets} wicket${matchedBowler.wickets === 1 ? '' : 's'} for ${matchedBowler.runsConceded} runs in ${matchedBowler.overs} overs with the ball.`,
      grounded: true,
    };
  }
  if (matchedBatter && !/bowl|wicket|economy/.test(q)) {
    return {
      answer: `${matchedBatter.name} (${matchedBatter.team}) has ${matchedBatter.runs} runs off ${matchedBatter.balls} balls (${matchedBatter.fours} fours, ${matchedBatter.sixes} sixes, SR ${matchedBatter.strikeRate})${matchedBatter.isOut ? ` — ${matchedBatter.dismissal}` : ' (not out)'}.`,
      grounded: true,
    };
  }
  if (matchedBowler) {
    return {
      answer: `${matchedBowler.name} (${matchedBowler.team}) has bowled ${matchedBowler.overs} overs, conceding ${matchedBowler.runsConceded} runs and taking ${matchedBowler.wickets} wicket${matchedBowler.wickets === 1 ? '' : 's'} (Econ ${matchedBowler.economy}).`,
      grounded: true,
    };
  }

  // Target / required runs / chase
  if (/target|need|required|chase|win/.test(q)) {
    if (facts.target === null) {
      return {
        answer: `${facts.battingTeam} is batting first in innings 1 (${facts.score} in ${facts.overs} overs), so no target has been set yet.`,
        grounded: true,
      };
    }
    return {
      answer: `Target is ${facts.target}. ${facts.battingTeam} needs ${facts.requiredRuns} runs from ${facts.ballsRemaining} balls (RRR ${facts.requiredRunRate}).`,
      grounded: true,
    };
  }

  // Sixes / fours / boundaries / extras / dot balls
  if (/six|6s/.test(q)) {
    return {
      answer: `There have been ${facts.sixesCount} six${facts.sixesCount === 1 ? '' : 'es'} hit in the current match loop.`,
      grounded: true,
    };
  }
  if (/four|4s|boundar/.test(q)) {
    return {
      answer: `There have been ${facts.foursCount} four${facts.foursCount === 1 ? '' : 's'} and ${facts.sixesCount} six${facts.sixesCount === 1 ? '' : 'es'} (${facts.foursCount + facts.sixesCount} total boundaries) in this match loop.`,
      grounded: true,
    };
  }
  if (/extra|wide|no ball|bye/.test(q)) {
    return {
      answer: `${facts.extrasTotal} extras have been conceded so far in this match loop.`,
      grounded: true,
    };
  }
  if (/dot/.test(q)) {
    return {
      answer: `There have been ${facts.dotBallsCount} dot balls bowled in this match loop.`,
      grounded: true,
    };
  }

  // Run rate
  if (/run rate|crr|scoring rate/.test(q)) {
    return {
      answer: `${facts.battingTeam}'s current run rate is ${facts.runRate} (${facts.score} in ${facts.overs} overs).`,
      grounded: true,
    };
  }

  // Score / status / summary / overs / wickets / last ball
  if (/score|status|over|wicket|happening|summary|last ball|recent/.test(q)) {
    const base = `${facts.battingTeam} is ${facts.score} in ${facts.overs} overs (CRR ${facts.runRate}).`;
    const top = facts.topScorer
      ? ` Top scorer: ${facts.topScorer.name} (${facts.topScorer.runs} off ${facts.topScorer.balls}).`
      : '';
    const res = facts.resultText ? ` Result: ${facts.resultText}` : '';
    return { answer: `${base}${top}${res}`, grounded: true };
  }

  // Safe refusal for anything unrecognized that might tempt hallucination
  return {
    answer:
      "I can't answer that from the stored match data. Try asking about the score, run rate, top scorer, top wicket-taker, target, boundaries, extras, or a specific player in this match.",
    grounded: false,
  };
}

export async function askTheMatch(
  question: string,
  facts: MatchFacts,
): Promise<{
  answer: string;
  grounded: boolean;
  refused: boolean;
  source: 'gemini' | 'deterministic';
}> {
  if (isQuestionOutOfScope(question)) {
    return {
      answer:
        "I can only answer questions using this match's stored ball-by-ball data. I don't have information for that question.",
      grounded: false,
      refused: true,
      source: 'deterministic',
    };
  }

  const raw = await callGemini(
    [
      'You are Krikbuzz Live Match Analyst. Answer ONLY using the MatchFacts JSON provided.',
      'STRICT RULES:',
      '1. Never invent, estimate, or assume any number, player stat, weather, crowd, injury, career record, or future prediction.',
      '2. If the MatchFacts JSON cannot directly answer the question, set refused=true and explain clearly that the stored match data does not contain that answer.',
      '3. Keep answers concise (1–2 sentences).',
      '4. Respond ONLY with valid JSON: {"answer": string, "grounded": boolean, "refused": boolean}.',
    ].join('\n'),
    `MatchFacts: ${JSON.stringify(facts)}\n\nQuestion: ${question}`,
    0.0,
    true,
  );

  const parsed = safeParseJson<{
    answer?: string;
    grounded?: boolean;
    refused?: boolean;
  }>(raw);

  if (parsed && typeof parsed.answer === 'string' && parsed.answer.trim().length > 0) {
    const cleanAnswer = parsed.answer.trim();
    if (parsed.refused) {
      return {
        answer: cleanAnswer,
        grounded: false,
        refused: true,
        source: 'gemini',
      };
    }
    if (verifyAnswerNumbersGrounded(cleanAnswer, facts)) {
      return {
        answer: cleanAnswer,
        grounded: Boolean(parsed.grounded ?? true),
        refused: false,
        source: 'gemini',
      };
    }
    console.warn('[ai] Rejected ungrounded numeric answer from Gemini; using deterministic fallback.');
  }

  const fallback = answerDeterministically(question, facts);
  return {
    answer: fallback.answer,
    grounded: fallback.grounded,
    refused: !fallback.grounded,
    source: 'deterministic',
  };
}

// ============================================================
// (c) Chat Moderation (HTTP 422 on abuse)
// ============================================================

const ABUSIVE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern:
      /\b(f+u+c+k+\w*|f[*_#@.\-]{1,3}k\w*|s+h+i+t+\w*|s[*_#@.\-]{1,3}t\w*|b+i+t+c+h+\w*|b[*_#@.\-]{1,4}h\w*|a+s+s+h+o+l+e+\w*|b+a+s+t+a+r+d+\w*|m+o+t+h+e+r+f+\w*|c+u+n+t+\w*|d+i+c+k+h+e+a+d+\w*|p+r+i+c+k+\w*|w+h+o+r+e+\w*|s+l+u+t+\w*)\b/i,
    reason: 'Profanity is not allowed in match chat.',
  },
  {
    pattern:
      /\b(n+i+g+g+\w*|f+a+g+g+\w*|r+e+t+a+r+d+\w*|k+i+k+e+|c+h+i+n+k+|p+a+k+i+)\b/i,
    reason: 'Hate speech or slurs are not allowed.',
  },
  {
    pattern:
      /\b(kill yourself|kys|i will kill you|die you|go die|shoot you|rape|bomb threat|terrorist attack|stab you|murder you)\b/i,
    reason: 'Threats or encouragement of harm are strictly prohibited.',
  },
  {
    pattern:
      /\b(you(?:'re| are) (?:an? |so )?(stupid|idiot|moron|trash|pathetic|worthless|loser)|shut up (idiot|loser|moron|stupid))\b/i,
    reason: 'Personal harassment and insults are not allowed.',
  },
  {
    pattern:
      /\b(madarchod|bhenchod|chutiya|gaandu|harami|randi|bhosdike|mc\s*bc)\b/i,
    reason: 'Abusive language is not allowed in match chat.',
  },
];

function normalizeForModeration(text: string): string {
  return text
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/[$5]/g, 's')
    .replace(/[1!|]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[3]/g, 'e')
    .replace(/(.)\1{2,}/g, '$1$1')
    .replace(/[\._\-*]+/g, '');
}

export async function moderateChatMessage(text: string): Promise<{
  allowed: boolean;
  reason?: string;
  source: 'rules' | 'gemini';
}> {
  const normalized = normalizeForModeration(text);
  for (const rule of ABUSIVE_PATTERNS) {
    if (rule.pattern.test(text) || rule.pattern.test(normalized)) {
      return { allowed: false, reason: rule.reason, source: 'rules' };
    }
  }

  // Optional Gemini pass for subtle harassment/abuse
  const raw = await callGemini(
    'You are a strict live sports chat moderator. Flag hate speech, slurs, profanity, harassment, threats, sexual abuse, or severe spam. Allow normal passionate cricket banter like "What a shot!", "Bad over", "Out!", "We are losing". Return ONLY JSON: {"allowed": boolean, "reason": string}.',
    `Message: ${JSON.stringify(text)}`,
    0.0,
    true,
  );

  const parsed = safeParseJson<{ allowed?: boolean; reason?: string }>(raw);
  if (parsed && typeof parsed.allowed === 'boolean') {
    return {
      allowed: parsed.allowed,
      reason: parsed.allowed
        ? undefined
        : parsed.reason || 'Message flagged by AI moderation.',
      source: 'gemini',
    };
  }

  return { allowed: true, source: 'rules' };
}

// ============================================================
// (d) G2 Innings Summary with 3 Highlights
// ============================================================

export function buildDeterministicInningsSummary(
  inn: InningsScorecard,
): { summaryText: string; highlights: string[] } {
  const summaryText = `${inn.battingTeam} finished on ${inn.runs}/${inn.wickets} in ${inn.overs} overs (RR ${inn.runRate}).`;

  const topBatter = [...inn.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const topBowler = [...inn.bowlers].sort(
    (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded,
  )[0];
  const biggestOver = [...inn.overSummaries].sort((a, b) => b.runs - a.runs)[0];

  const h1 = topBatter
    ? `Top knock: ${topBatter.name} scored ${topBatter.runs} off ${topBatter.balls} balls (${topBatter.fours} fours, ${topBatter.sixes} sixes).`
    : `${inn.battingTeam} posted ${inn.runs} runs across ${inn.overs} overs.`;
  const h2 =
    topBowler && topBowler.wickets > 0
      ? `Pick of the bowlers: ${topBowler.name} took ${topBowler.wickets}/${topBowler.runsConceded} in ${topBowler.overs} overs (Econ ${topBowler.economy}).`
      : `Discipline check: ${inn.bowlingTeam} conceded ${inn.extras.total} extras (${inn.extras.wides} wides, ${inn.extras.noBalls} no-balls).`;
  const h3 = biggestOver
    ? `Momentum swing: Over ${biggestOver.over} (bowled by ${biggestOver.bowler}) produced ${biggestOver.runs} run${biggestOver.runs === 1 ? '' : 's'} and ${biggestOver.wickets} wicket${biggestOver.wickets === 1 ? '' : 's'}.`
    : `Run rate stood at ${inn.runRate} with ${inn.wickets} wicket${inn.wickets === 1 ? '' : 's'} lost.`;

  return { summaryText, highlights: [h1, h2, h3] };
}

export async function generateInningsSummary(
  inn: InningsScorecard,
): Promise<{ summaryText: string; highlights: string[]; source: 'gemini' | 'fallback' }> {
  const payload = {
    innings: inn.innings,
    battingTeam: inn.battingTeam,
    bowlingTeam: inn.bowlingTeam,
    runs: inn.runs,
    wickets: inn.wickets,
    overs: inn.overs,
    runRate: inn.runRate,
    extras: inn.extras,
    batters: inn.batters.slice(0, 6),
    bowlers: inn.bowlers.slice(0, 6),
    overSummaries: inn.overSummaries,
  };

  const raw = await callGemini(
    'Summarize this completed cricket innings using ONLY the provided JSON stats. Return ONLY valid JSON: {"summaryText": string (1 crisp sentence), "highlights": [string, string, string] (EXACTLY 3 short bullet strings)}. Never invent any number not in the JSON.',
    JSON.stringify(payload),
    0.2,
    true,
  );

  const parsed = safeParseJson<{ summaryText?: string; highlights?: string[] }>(raw);
  if (
    parsed &&
    typeof parsed.summaryText === 'string' &&
    Array.isArray(parsed.highlights) &&
    parsed.highlights.length === 3 &&
    parsed.highlights.every((h) => typeof h === 'string' && h.trim().length > 0)
  ) {
    const allowed = extractAllowedNumbers(payload);
    const combined = `${parsed.summaryText} ${parsed.highlights.join(' ')}`;
    const nums = combined.match(/\d+(?:\.\d+)?/g) || [];
    if (nums.every((n) => allowed.has(n) || allowed.has(String(Number(n))))) {
      return {
        summaryText: parsed.summaryText.trim(),
        highlights: parsed.highlights.map((h) => h.trim()),
        source: 'gemini',
      };
    }
  }

  return {
    ...buildDeterministicInningsSummary(inn),
    source: 'fallback',
  };
}
