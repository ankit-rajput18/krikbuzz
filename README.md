
# 🏏 Krikbuzz Live

A real-time, mobile-first cricket match centre with AI commentary, grounded match Q&A, over predictions, moderated fan chat, and horizontally scalable WebSockets.

## ✨ Highlights

- ⚡ **Sub-second live fan-out (M3)**: Native WebSocket hub at `/ws?matchId=<id>&since=<seq>` backed by PostgreSQL + optional Redis pub/sub (`krikbuzz:match:<id>`).
- 🔄 **Zero-gap reconnect replay (M3)**: Reconnecting clients pass their last `seq`. The hub subscribes to live events into a temporary per-client buffer *before* querying Postgres for `seq > since`, replays missed balls in ascending `seq` order, drains buffered live frames while deduping by `seq`, and then transitions to live streaming.
- 🎲 **Always-live `demo` match simulator**: 5-over-per-innings demo match delivering a ball every 2.5s by default, archiving completed loops in-place (`loop_number` increments) while keeping `seq` strictly monotonically increasing forever.
- 🔐 **Auth & RBAC (M1)**: `bcryptjs` + JWT Bearer tokens; public signup always forces `role: "fan"`, admin credentials seeded from env for `POST /api/matches/:id/simulate`.
- 🎯 **Predictions & live leaderboard (M4)**: Bucket predictions (`0-5`, `6-10`, `11+`), locked the instant an over starts, unique constraint per `(match_id, loop_number, user_id, innings, over)`, automatic scoring on over end (`10` exact, `3` adjacent, `0` opposite), live WebSocket leaderboard broadcast.
- 💬 **Moderated fan chat (M5)**: Real-time match chat with sliding-window rate limit (`5` messages / `10s`, Redis sorted set or in-memory fallback → HTTP `429`) and AI + rule-based abuse moderation (HTTP `422`, never persisted or broadcast).
- 🤖 **Grounded AI (M6 & G2)**: Gemini REST integration with deterministic fallbacks when `GEMINI_API_KEY` is unset or rate-limited:
  - Async 1-line ball commentary (never blocks live ball fan-out)
  - "Ask the match" Q&A grounded strictly in stored `MatchFacts`, with out-of-scope refusal and numeric post-validation
  - G2: Automatic AI innings summary with 3 highlights at innings end
- 📈 **Horizontal WS scaling (G1)**: `docker-compose.yml` + `nginx.conf` run **2 API instances** (`api-1`, `api-2`) sharing Postgres + Redis pub/sub, plus a Redis leader lock so only one instance simulates balls.

## 🧱 Tech Stack

| Layer | Choice |
| --- | --- |
| Frontend | React 18, Vite, TypeScript, Tailwind CSS, Lucide icons |
| Backend | Node.js, Express, native `ws`, TypeScript, Zod |
| Database | PostgreSQL (`pg`) |
| Realtime / Scale | Redis pub/sub + distributed rate limiter + leader lock (`ioredis`, graceful single-instance fallback) |
| AI | Gemini REST API (default `gemini-3.6-flash`) + strict grounded deterministic fallbacks |
| Testing | Vitest, Supertest, `ws`, `pg-mem` (in-memory Postgres for zero-setup CI test runs) |

## 🚀 Quick Start

### ☁️ Production deployment settings

- **Render backend**: Set `NODE_ENV=production`, `DATABASE_URL`, a unique strong `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `CORS_ORIGIN=https://krikbuzzz-alpha.vercel.app`. Render supplies `PORT`. `REDIS_URL` is optional; without it the API falls back to in-memory pub/sub and rate limiting. `GEMINI_API_KEY` is optional.
- **Vercel frontend**: Set `VITE_API_URL=https://krikbuzz-68cu.onrender.com` and `VITE_WS_URL=wss://krikbuzz-68cu.onrender.com`, then redeploy after changing either variable.
- Authentication uses Bearer JWTs in browser local storage; it does not use cookies or Google OAuth.

### 💻 Option A: Local Node + your Postgres & Redis URLs

1. Copy `.env.example` to `.env` and fill in `DATABASE_URL` (local Postgres, Neon, Supabase, etc.), optional `REDIS_URL`, and optional `GEMINI_API_KEY`.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run schema migration & seed (also runs automatically on server startup):
   ```bash
   npm run migrate
   npm run seed
   ```
4. Start API server and React client (in two terminals):
   ```bash
   npm run dev:server   # http://localhost:4000 & ws://localhost:4000/ws
   npm run dev:client   # http://localhost:5173 (proxies /api and /ws to :4000)
   ```

### 🐳 Option B: Docker Compose (Postgres + Redis + 2 API instances + Nginx)

Demonstrates **G1 horizontal scaling** out of the box:

```bash
docker compose up --build
```

Nginx listens on `http://localhost:4000` and balances HTTP + `/ws` upgrades across `api-1` and `api-2`. Redis pub/sub delivers every ball simulated by the leader instance to fans connected to *both* instances.

### 🔑 Test Logins

- **Admin (seeded automatically on startup via `.env`)**:
  - Email: `admin@krikbuzz.local`
  - Password: `Admin@Krikbuzz2026`
  - Role: `admin` (can trigger `POST /api/matches/:id/simulate`)
- **Fan account**:
  - Sign up via the UI (**Sign in → Sign up**) or `POST /api/auth/signup` — all public signups are assigned `role: "fan"`.

## 📋 Feature Status

| Requirement | Feature | Status |
| --- | --- | --- |
| **M1** | Auth & Roles (`fan` / `admin` enforced server-side) | ✅ Done |
| **M2** | Sequenced live feed & ball-accurate scorecard | ✅ Done |
| **M3** | Sub-second WebSocket fan-out & `?since=<seq>` reconnect replay | ✅ Done |
| **M4** | Over predictions (`0-5`, `6-10`, `11+`), locking, scoring, live leaderboard | ✅ Done |
| **M5** | Real-time fan chat, 5 msg/10s rate limit (`429`), AI moderation (`422`) | ✅ Done |
| **M6** | Grounded AI ball commentary & "Ask the match" with refusal guardrails | ✅ Done |
| **M7** | Mobile-first responsive UI, loading/empty/error states, accessibility | ✅ Done |
| **G1** | Horizontal WebSocket scaling across 2 instances via Redis pub/sub | ✅ Done |
| **G2** | AI innings summary with 3 highlights at innings end | ✅ Done |
| **Bonus** | Wicket push notifications, PWA offline scorecard, Voice "Ask the match" | ✅ Done |

## 🤖 AI Usage Log

- **Runtime AI (Gemini `gemini-2.0-flash` + deterministic fallbacks)**:
  - **Ball commentary**: Single-delivery JSON only; runs asynchronously so it never blocks live WebSocket ball fan-out.
  - **Ask the match**: Strictly grounded in computed `MatchFacts` from PostgreSQL; out-of-scope questions are refused and numeric post-validation rejects ungrounded numbers.
  - **Chat moderation**: Rule-based + Gemini moderation pass returning HTTP `422` on abuse.
  - **Innings summary (G2)**: 1-sentence summary + 3 highlights generated from completed innings stats.
- **Development**: Built with AI coding assistance (architecture, TypeScript/React/Express implementation, Vitest unit/contract/load tests, and documentation), with all tests and builds verified locally.

## 🔌 API & WebSocket Contract

| Endpoint | Auth | Response |
| --- | --- | --- |
| `GET /api/health` | Public | `{ "status": "ok", ... }` |
| `POST /api/auth/signup` | Public | `201 { "token", "user" }` (always `role: "fan"`) |
| `POST /api/auth/login` | Public | `200 { "token", "user" }` |
| `GET /api/auth/me` | Bearer | `200 { "user" }` |
| `GET /api/matches` | Public | `200 { "matches": [...] }` |
| `GET /api/matches/:id` | Public | `200 { "match", "scorecard", "summaries" }` |
| `GET /api/matches/:id/balls?since=<seq>` | Public | `200 { "balls": [...], "latestSeq" }` |
| `GET /api/matches/:id/scorecard` | Public | `200 { "scorecard" }` |
| `GET /api/matches/:id/summaries` | Public | `200 { "summaries": [...] }` |
| `POST /api/matches/:id/predictions` | Bearer | `201 { "prediction" }` (`409` locked/duplicate) |
| `GET /api/matches/:id/predictions/me` | Bearer | `200 { "predictions": [...] }` |
| `GET /api/matches/:id/leaderboard` | Public | `200 { "leaderboard": [...] }` |
| `GET /api/matches/:id/chat` | Public | `200 { "messages": [...] }` |
| `POST /api/matches/:id/chat` | Bearer | `201 { "message" }` (`429` rate limit, `422` moderation) |
| `POST /api/matches/:id/ask` | Optional | `200 { "answer", "grounded", "refused", "source" }` |
| `POST /api/matches/:id/simulate` | Admin | `200 { "ball", "scorecard", "match" }` (`401`/`403` otherwise) |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Frames with `type: "ball"` and increasing integer `seq` |

Additional WS frame types: `"commentary"` (async AI line), `"chat"`, `"leaderboard"`, `"summary"` (G2 3-highlight summary), `"match_state"`, and `"ready"`.

## 🧪 Running Tests & Builds

```bash
npm test             # Unit + contract + 50-client WS load & reconnect replay tests
npm run test:unit    # Scorecard, prediction scoring/lock, AI guardrails
npm run test:integration
npm run test:load    # 50 simultaneous WS clients (< 1s fan-out) + reconnect replay
npm run build        # TypeScript compile for server + Vite production build for client
```

## 📝 Walkthrough Notes

### 1. How a reconnecting fan gets missed balls without gaps or duplicates
When a client connects to `/ws?matchId=<id>&since=<lastSeq>`, the server:
1. Adds the socket to the match room in `replaying = true` mode and ensures a pub/sub subscription *before* running the DB query.
2. Runs `SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC`.
3. Streams all replayed rows while tracking `lastSentSeq`.
4. Any live event arriving during step 2 is held in `session.buffer`. Once replay finishes, the server flushes `session.buffer`, skipping any ball where `seq <= lastSentSeq`, and flips `replaying = false`.

On the frontend, `useMatchSocket` updates `lastSeqRef` on every ball and reconnects with exponential backoff passing `?since=<lastSeqRef.current>`.

### 2. How we stop the AI from inventing stats
1. **Ball commentary** receives *only* the single delivery's JSON (`batsman`, `bowler`, runs, extra/wicket type, current score/overs) and never blocks the live ball frame.
2. **"Ask the match"** receives a compact `MatchFacts` snapshot computed deterministically from Postgres balls. Clearly out-of-scope questions (weather, salary, career stats, future winners) are refused before calling Gemini.
3. **Numeric post-validation**: every number in Gemini's response is extracted and checked against the set of numbers present in `MatchFacts`. If any ungrounded number appears, the response is rejected and replaced with a deterministic lookup answer.

### 3. What breaks first at 100,000 concurrent fans
1. **Per-connection OS file descriptors & memory on a single WS node** → Fix by running a pool of stateless WS gateway pods behind an L4/L7 load balancer with Redis pub/sub (or dedicated fan-out tier like NATS/Kafka/Socket cluster) and pre-serializing each JSON frame once per room (already done in `broadcastToRoom`).
2. **PostgreSQL read spike on mass reconnect ("thundering herd")** → After a network blip, 100k clients hitting `?since=seq` simultaneously would saturate Postgres. Fix with a **Redis ring buffer / sorted set** storing the last N balls per match so replay queries hit Redis in memory, falling back to Postgres read replicas only for deep history, plus jittered exponential reconnect backoff.
3. **Write/broadcast amplification on `ball` payload** → Sending the full scorecard on every ball to 100k sockets multiplies bandwidth. Switch to small delta ball frames + CDN-cached `/scorecard` snapshots or coalesced 200ms state ticks.
4. **LLM API rate limits / cost** → Commentary and innings summaries are generated *once per ball/innings* (not per fan!) and broadcast. "Ask the match" should add semantic/exact response caching per `(matchId, lastSeq, normalizedQuestion)` plus per-user rate limits.
=======
# krikbuzz

