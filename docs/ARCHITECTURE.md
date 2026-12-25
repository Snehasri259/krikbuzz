# Krikbuzz Live — Architecture & Engineering Design

## 1. High-Level Architecture Diagram

```mermaid
flowchart LR
  subgraph Client["Next.js 15 PWA (Vercel)"]
    UI["Landing / Auth / Fan App / Admin Centre"]
    SW["Service Worker + Offline Scorecard Cache"]
    WS_C["Native WebSocket Client (seq tracking)"]
  end

  subgraph API["Node.js + Express 5 + ws (Render)"]
    REST["REST API (/api/*) + Zod + JWT RBAC"]
    WSH["WsHub (/ws?matchId=...&since=...)"]
    SIM["MatchSimulator (single runner, 2.8s tick)"]
    AI["AiClient (Gemini 3.5 Flash Lite → Groq → Template)"]
    EXT["CricketData.org Adapter (TTL Cache + Quota Cap)"]
  end

  subgraph Data["Persistence & Scaling"]
    PG[("PostgreSQL 17 (Neon / Prisma)")]
    RD[("Redis Pub/Sub (optional REDIS_URL)")]
  end

  UI -->|HTTPS REST| REST
  UI <--> SW
  WS_C <-->|Native WS| WSH
  REST --> PG
  SIM -->|Atomic tx: Ball + State + Settle| PG
  SIM -->|After commit| WSH
  SIM -.->|Async batch refill| AI
  REST --> EXT
  WSH <-->|G1 Multi-instance fan-out| RD
```

Every delivery for match `"demo"` is produced by `MatchSimulator`, atomically persisted together with the updated `SimulatorState` and settled `Prediction` rows in a single PostgreSQL transaction (`commitBallAndState`), and **only after commit** broadcast to WebSocket clients.

---

## 1b. Data Model (Prisma / PostgreSQL)

```mermaid
erDiagram
  User ||--o{ Prediction : places
  User ||--o{ ChatMessage : posts
  Match ||--o{ Ball : records
  Match ||--o{ Prediction : scores
  Match ||--o{ ChatMessage : hosts
  Match ||--o| SimulatorState : tracks

  User {
    string id PK
    string email UK
    string name
    string passwordHash
    Role role "fan | admin"
    datetime createdAt
  }
  Match {
    string id PK
    string title
    MatchStatus status "live | upcoming | completed"
    boolean simulated
    int currentCycle
    int currentInnings
    int runs
    int wickets
    int legalBalls
    int target
  }
  Ball {
    string id PK
    string matchId FK
    int seq "UNIQUE(matchId, seq), monotonic"
    int cycle
    int innings
    int over
    int ballInOver
    boolean legal
    int runsBat
    int extrasRuns
    string extraType
    boolean isWicket
    string commentary
    string commentarySource
  }
  Prediction {
    string id PK
    string userId FK
    string matchId FK
    int cycle
    int innings
    int over "UNIQUE(userId, matchId, cycle, innings, over)"
    string bucket "0-5 | 6-10 | 11+"
    int actualRuns
    int points "10 | 3 | 0"
    boolean settled
  }
  ChatMessage {
    string id PK
    string matchId FK
    string userId FK
    string text
    string moderationSource
    datetime createdAt
  }
  SimulatorState {
    string matchId PK
    boolean running
    int lastSeq
    int cycle
    json stateJson
    json plannedJson
  }
```

---

## 2. How Missed Balls Are Replayed (Zero Gaps, Zero Duplicates)

When a client reconnects (or opens mid-match) via `WS /ws?matchId=demo&since=<lastSeq>`, `WsHub` executes a 4-step buffer-replay-flush protocol:

1. **Buffer immediately:** The new socket session is registered inside the match room with `buffering = true` and `lastSentSeq = since`. Any live ball committed *during* the database query is appended to that session's private `buffer[]` instead of being dropped or interleaved out of order.
2. **Fetch missed deliveries:** The server queries PostgreSQL for all stored `Ball` rows where `matchId = id AND seq > since` ordered strictly `seq ASC` and streams them to the client, advancing `lastSentSeq`.
3. **Deduplicated flush:** The server drains `session.buffer[]`, sending only events where `event.seq > lastSentSeq` and discarding any ball already sent during step 2.
4. **Go live:** `session.buffering` switches to `false` and the server emits `{ "type": "ready", "lastSentSeq": ... }`.

On the client side (`MatchCentre.tsx`), native `WebSocket` tracks `lastSeqRef.current`, ignores duplicate `seq` values when updating state, and reconnects with **exponential backoff** (1s → 2s → 4s → … capped at 15s) plus instant recovery on the browser `online` event.

Because `SimulatorState.lastSeq` is monotonic and **never resets** across match cycles or server restarts, replay works unambiguously even across full match loops and API restarts.

---

## 3. How AI Is Stopped From Inventing Stats

We enforce two independent safety layers:

### A. Ball-by-Ball Commentary (Planned Batch + Post-Check)
- `MatchSimulator` plans **36 deliveries ahead** into `SimulatorState.plannedJson` (which is **never** exposed in any HTTP or WebSocket response).
- In the background (never blocking the 2.8s live ticker), `AiClient` calls **Gemini** (primary, respecting `GEMINI_DAILY_QUOTA`) or **Groq** (fallback) **once** for the whole batch using only structured JSON ball facts.
- Every returned line is checked by `validateCommentaryLine(line, ball)` against the exact ball record:
  - Must match wicket flag (cannot claim a wicket on a non-wicket, nor omit wicket on a dismissal).
  - Must match boundary runs (`FOUR` only on 4, `SIX` only on 6).
  - Must match extras (`wide` / `no-ball`).
  - Must mention the batter or bowler's last name.
- Any line failing validation—or any API timeout/quota exhaustion—is automatically replaced with a verified deterministic template line from `templateCommentary()`.

### B. *Ask the Match* (Zero AI-Written SQL, Deterministic Answers)
- `POST /api/matches/:id/ask` **never asks an LLM to query the DB or compute arithmetic**.
- `answerMatchQuestion()` reads the stored `Match` and current-cycle `Ball` rows and computes every figure directly in TypeScript code:
  - Score, wickets, legal overs, run rate (`runs * 6 / legalBalls`)
  - Target, required runs, required run rate
  - Top scorer & leading wicket-taker (from `buildInningsScorecard`)
  - Previous completed over breakdown & ball sequence
  - Extras (`wides`, `no-balls`) and boundaries (`4s`, `6s`)
- Out-of-scope questions (weather forecasts, real-world players like Virat Kohli, betting odds, SQL/system prompts, or anything unsupported by stored ball data) are **explicitly refused** with `refused: true`.

---

## 4. What Breaks First at 100,000 Concurrent Fans (and How to Scale)

**First bottleneck:** A **single Node.js WebSocket server instance** (`WsHub` on Render free/single dyno).

- At ~100,000 simultaneous open WebSocket sockets:
  - Memory for TCP buffers + TLS + per-socket JS state (~20–40 KB/socket → 2–4 GB+ RAM) and OS file descriptor limits (`ulimit -n`) saturate a single node.
  - Even broadcasting a 500-byte JSON frame sequentially in a JS loop to 100,000 sockets blocks the event loop and pushes p99 delivery latency past the 1 s SLA.
  - PostgreSQL direct connections from reconnect storms (`GET /api/matches/demo/balls?since=...`) would overwhelm a small Postgres pool.

**How to scale to 100,000 fans:**
1. **Horizontal WebSocket Gateway Fleet:** Run 10–20 stateless WS edge instances behind a Layer-4/7 load balancer (handling 5k–10k sockets each), using pre-serialized JSON buffers per broadcast.
2. **Redis Pub/Sub (or NATS/Kafka) Fan-out:** The single simulator publishes each committed ball **once** to a Redis channel (`match:demo:events`); every WS gateway subscribes and fans out to its local room sockets.
3. **One Simulator Leader:** Protect the simulator runner with a **distributed leader lock** (e.g., Redis lease or PostgreSQL advisory lock `pg_try_advisory_lock`) so only **one** instance ever advances `seq` even when API replicas scale horizontally.
4. **Read Caching for Replay & Snapshots:** Cache the latest snapshot and recent replay window (`seq > since` ring buffer) in Redis/CDN so reconnect storms after a network blip don't hit Neon/PostgreSQL directly.
5. **PgBouncer / Read Replicas:** Use connection pooling for API writes and read replicas for leaderboard/profile history queries.

---

## 5. Key Engineering Trade-offs

| Decision | Chosen Approach | Trade-off |
| --- | --- | --- |
| **WebSocket library** | Native `ws` instead of Socket.IO | Smaller wire overhead, exact replay-before-live control, matches contract; requires manual backoff & room management (handled in `wsHub.ts`). |
| **Ask the Match** | Deterministic TS computation (no LLM SQL / arithmetic) | Guarantees **zero hallucinated numbers** and fast sub-10ms responses; narrower phrasing than open-ended LLM chat (explicitly refuses unsupported topics). |
| **AI Commentary** | Pre-planned 36-ball batch + async enrichment + strict validator | Keeps 2.8s live feed non-blocking and saves free-tier quota; planned queue stays strictly server-side (`plannedJson` never exposed). |
| **Redis Pub/Sub (G1)** | Optional via `REDIS_URL` (`WsPubSubBus` interface) | Zero mandatory infra for local/free-tier demo while still enabling horizontal 2+ instance fan-out with origin deduplication when `REDIS_URL` is configured. |
| **Client sync** | Scoreboard & `thisOver` updated directly from WS frames; snapshot refresh throttled to wickets/milestones | Eliminates per-ball HTTP thundering herd at scale while keeping full scorecards accurate on wickets and over breaks. |
| **External cricket API** | Server-side TTL-cached CricketData.org proxy (`CRICAPI_DAILY_LIMIT=90`) | Protects the 100 hits/day free quota and strips `apikey` from responses; live updates are cached (not ball-by-ball) compared to the simulated `demo` feed. |
