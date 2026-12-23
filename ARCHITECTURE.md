# 🏗️ Krikbuzz Live — Architecture

## 🗺️ System Architecture Diagram

```mermaid
flowchart LR
    Client["📱 React + Vite PWA\n(WebSocket + Offline Cache)"]
    Nginx["⚖️ Nginx Gateway\n(:4000 HTTP + /ws)"]
    API1["🟢 API Instance 1\n(Express + native ws)"]
    API2["🟢 API Instance 2\n(Express + native ws)"]
    Sim["🎲 Ball Simulator\n(Leader Lock)"]
    PG[("🐘 PostgreSQL\n(Neon / Local)")]
    Redis[("⚡ Redis\n(Pub/Sub + Rate Limit + Lock)")]
    AI["🤖 Gemini API\n(+ Deterministic Fallback)"]

    Client <-->|"HTTP / REST + WS /ws?matchId=demo&since=seq"| Nginx
    Nginx <--> API1
    Nginx <--> API2
    API1 <--> PG
    API2 <--> PG
    API1 <-->|"krikbuzz:match:id"| Redis
    API2 <-->|"krikbuzz:match:id"| Redis
    Sim -->|"1 ball / 2.5s"| API1
    API1 -.->|"Async Commentary / Ask / Mod / G2"| AI
```

---

## 🗄️ Data Model

```mermaid
erDiagram
    USERS ||--o{ PREDICTIONS : places
    USERS ||--o{ CHAT_MESSAGES : sends
    MATCHES ||--o{ BALLS : records
    MATCHES ||--o{ PREDICTIONS : scopes
    MATCHES ||--o{ CHAT_MESSAGES : hosts
    MATCHES ||--o{ INNINGS_SUMMARIES : summarizes

    USERS {
        uuid id PK
        text email UK
        text password_hash
        text name
        text role "fan | admin"
        timestamptz created_at
    }

    MATCHES {
        text id PK
        text title
        text status "live | innings_break | completed | upcoming"
        int loop_number
        int current_innings
        int target
        int last_seq
        boolean is_demo
        boolean sim_paused
    }

    BALLS {
        uuid id PK
        text match_id FK
        int loop_number
        int seq "UNIQUE(match_id, seq)"
        int innings
        int over_number
        int ball_in_over
        boolean is_legal
        int total_runs
        text extra_type
        boolean is_wicket
        text commentary
    }

    PREDICTIONS {
        uuid id PK
        text match_id FK
        int loop_number
        uuid user_id FK
        int innings
        int over_number
        text bucket "0-5 | 6-10 | 11+"
        int points "10 | 3 | 0"
        text status "pending | scored"
    }

    CHAT_MESSAGES {
        uuid id PK
        text match_id FK
        uuid user_id FK
        text user_name
        text text
        timestamptz created_at
    }

    INNINGS_SUMMARIES {
        uuid id PK
        text match_id FK
        int loop_number
        int innings
        text summary_text
        jsonb highlights_json
        text source "gemini | fallback"
    }
```

### 📌 Key Schema Invariants
- 🔢 **Monotonic Sequencing**: `UNIQUE (match_id, seq)` on `balls` paired with `SELECT ... FOR UPDATE` on `matches` guarantees zero duplicate or out-of-order `seq` numbers across concurrent writers.
- 🔁 **In-Place Demo Looping**: When `demo` completes, `loop_number` increments while `seq` keeps increasing monotonically, preserving full replay history.
- 🎯 **No Double Predictions**: `UNIQUE (match_id, loop_number, user_id, innings, over_number)` enforces one prediction per fan per over at the database level.

---

## ⚖️ Architectural Trade-offs

| Decision | Chosen Approach | Alternative | Why & Trade-off |
| --- | --- | --- | --- |
| 🔌 **WebSocket Protocol** | Native `ws` at `/ws?matchId=<id>&since=<seq>` | Socket.IO | Zero custom framing overhead; any standard WS client or load-test harness connects directly. Trade-off: manual heartbeat & reconnect backoff in `useMatchSocket`. |
| 🔄 **Reconnect Replay** | Subscribe to pub/sub into per-client buffer *before* querying Postgres `seq > since`, then drain & dedupe | Query DB first, then subscribe | Eliminates the race condition where a live ball lands during the DB query and is missed. |
| 🤖 **AI Commentary Latency** | Fire-and-forget async Gemini call; broadcast `ball` immediately, then `commentary` | Wait for LLM before broadcasting `ball` | Keeps live score fan-out well under `< 1s` regardless of LLM latency or rate limits. |
| 🛡️ **AI Hallucination Guard** | Strict `MatchFacts` JSON + out-of-scope regex refusal + numeric post-validation | Unconstrained LLM prompt | Guarantees no invented stats; falls back to deterministic answers if Gemini outputs an ungrounded number. |
| 📈 **Horizontal Scaling (G1)** | Redis pub/sub + Redis `SET NX PX` simulator leader lock + Nginx `least_conn` | Single-node in-memory bus | Allows 2+ API instances to share live rooms without double-simulating; gracefully falls back to in-memory when `REDIS_URL` is unset. |
| 🧪 **Test Database** | `pg-mem` (in-memory Postgres) for Vitest | Requiring live Docker Postgres in CI | Enables zero-setup `npm test` anywhere while using the exact same `pg` SQL queries. |

---

## 🚀 What Breaks First at 100,000 Concurrent Fans?

1. 🐘 **Postgres Thundering Herd on Reconnect**: 100k clients reconnecting with `?since=seq` after a network blip would overwhelm Postgres reads → **Fix**: cache the last N balls per match in a **Redis sorted set** for in-memory replay + jittered client reconnect backoff.
2. 📡 **Broadcast Payload Amplification**: Sending the full `scorecard` inside every `ball` frame to 100k sockets multiplies egress → **Fix**: emit compact ball-delta frames and serve `/scorecard` snapshots from Redis/CDN.
3. 🧠 **Single-Node WS Memory & FDs**: One Node process hits OS file-descriptor and event-loop limits → **Fix**: shard across stateless WS gateway pods behind an L4/L7 load balancer with Redis pub/sub.
