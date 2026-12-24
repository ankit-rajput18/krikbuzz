import type {
  AskResponse,
  BallRecord,
  ChatMessageRecord,
  InningsSummaryRecord,
  LeaderboardEntry,
  MatchRecord,
  MatchScorecard,
  PredictionBucket,
  PredictionRecord,
  User,
} from './types';

const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) || '').replace(/\/$/, '');

export function getWsBaseUrl(): string {
  const configured = import.meta.env.VITE_WS_URL as string | undefined;
  if (configured) return configured.replace(/\/$/, '');
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}`;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      (data as { error?: string }).error || `Request failed (${res.status})`,
      (data as { code?: string }).code,
      (data as { details?: unknown }).details,
    );
  }
  return data as T;
}

export const api = {
  signup: (email: string, password: string, name: string) =>
    request<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    }),

  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: (token: string) =>
    request<{ user: User }>('/api/auth/me', {}, token),

  listMatches: () =>
    request<{ matches: MatchRecord[] }>('/api/matches'),

  getMatchDetail: (matchId: string) =>
    request<{
      match: MatchRecord;
      scorecard: MatchScorecard;
      summaries: InningsSummaryRecord[];
    }>(`/api/matches/${encodeURIComponent(matchId)}`),

  getBallsSince: (matchId: string, since = 0) =>
    request<{ matchId: string; since: number; latestSeq: number; balls: BallRecord[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`,
    ),

  getLeaderboard: (matchId: string) =>
    request<{ matchId: string; leaderboard: LeaderboardEntry[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
    ),

  getMyPredictions: (matchId: string, token: string) =>
    request<{ predictions: PredictionRecord[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions/me`,
      {},
      token,
    ),

  submitPrediction: (
    matchId: string,
    payload: { innings: 1 | 2; over: number; bucket: PredictionBucket },
    token: string,
  ) =>
    request<{ prediction: PredictionRecord }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  getChat: (matchId: string) =>
    request<{ matchId: string; messages: ChatMessageRecord[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`,
    ),

  postChat: (matchId: string, text: string, token: string) =>
    request<{ message: ChatMessageRecord }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`,
      {
        method: 'POST',
        body: JSON.stringify({ text }),
      },
      token,
    ),

  askMatch: (matchId: string, question: string, token?: string | null) =>
    request<AskResponse>(
      `/api/matches/${encodeURIComponent(matchId)}/ask`,
      {
        method: 'POST',
        body: JSON.stringify({ question }),
      },
      token,
    ),

  simulate: (
    matchId: string,
    payload: { action?: 'ball' | 'pause' | 'resume' | 'status'; outcome?: string },
    token: string,
  ) =>
    request<{
      ball?: BallRecord;
      scorecard?: MatchScorecard;
      match: MatchRecord;
      status?: string;
    }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),
};
