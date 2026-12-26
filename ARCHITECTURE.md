# Krikbuzz Live — Architecture

This is a concise top-level overview of **Krikbuzz Live**. For the full engineering deep-dive (exact replay algorithm, AI hallucination guardrails, 100k-fan scaling breakdown, and trade-offs table), see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## High-Level System Diagram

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

## Core Data Model

Managed with **Prisma ORM** on **PostgreSQL** (`krikbuzz-api/prisma/schema.prisma`):

- **`User`** — `id`, `email` (unique), `name`, `passwordHash` (`bcrypt`), `role` (`fan` | `admin`).
- **`Match`** — `id`, `title`, `status` (`live` | `upcoming` | `completed`), `simulated`, `currentCycle`, `currentInnings`, `runs`, `wickets`, `legalBalls`, `target`.
- **`Ball`** — `id`, `matchId`, monotonic `seq` (`UNIQUE(matchId, seq)`), `cycle`, `innings`, `over`, `ballInOver`, `legal`, `runsBat`, `extrasRuns`, `extraType`, `isWicket`, `commentary`, `commentarySource`.
- **`Prediction`** — `id`, `userId`, `matchId`, `cycle`, `innings`, `over` (`UNIQUE(userId, matchId, cycle, innings, over)`), `bucket` (`0-5` | `6-10` | `11+`), `actualRuns`, `points` (`10` | `3` | `0`), `settled`.
- **`ChatMessage`** — `id`, `matchId`, `userId`, `text`, `moderationSource`, `createdAt`.
- **`SimulatorState`** — `matchId`, `running`, monotonic `lastSeq`, `cycle`, `stateJson`, `plannedJson` (never exposed via API/WS).

## Key Design Decisions & Guarantees

- **Gapless Reconnect Replay (M3):** `WS /ws?matchId=demo&since=<seq>` buffers live frames while querying PostgreSQL for `seq > since`, replays missed balls in strict `seq ASC` order, drains only unseen buffered frames, then switches live.
- **Anti-Hallucination AI (M6):** Batched commentary is validated against exact ball facts (`validateCommentaryLine`) with deterministic fallback. *Ask the Match* computes every statistic strictly in TypeScript from stored `Ball` rows and refuses out-of-scope questions.
- **Non-blocking Chat Moderation & Rate Limit (M5):** Messages failing moderation (`422`) do **not** consume a slot in the `5 msg / 10 s` sliding-window rate limiter (`429`).
- **Multi-Instance Scale-Out (G1):** Optional Redis pub/sub (`REDIS_URL`) fans out committed balls across multiple API/WS instances while keeping a single simulator leader.

## Further Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Full ER diagram, replay protocol, AI guardrails, 100k-fan scaling, and trade-offs
- [docs/API.md](docs/API.md) — Complete REST & WebSocket contract
- [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md) — Verification suite, 50-client WS load test, and security audit notes
