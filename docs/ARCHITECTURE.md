# Krikbuzz Live — Architecture & Engineering Design

## 1. High-Level Flow

```text
Next.js PWA (Vercel)
   ├── HTTPS REST  ──► Express API (Render) ──► Prisma ORM ──► PostgreSQL (Neon)
   ├── Native WS   ──► wsHub (/ws)          ◄── MatchSimulator (single runner, 2.8s tick)
   └── Service Worker + localStorage offline cache (scorecard works offline)
```

Every delivery for match `"demo"` is produced by `MatchSimulator`, atomically persisted together with the updated `SimulatorState` and settled `Prediction` rows in a single PostgreSQL transaction (`commitBallAndState`), and **only after commit** broadcast to WebSocket clients.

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
