# Krikbuzz Live — Test & Verification Results

Recorded on Windows (`Node.js` + PostgreSQL 17 + Next.js `15.5.31` + Vitest `3.2.7`).

## Summary Matrix

| Check | Command | Result |
| --- | --- | --- |
| API Typecheck | `npm.cmd run typecheck` (`krikbuzz-api`) | **PASS** (0 errors) |
| API Build + Prisma | `npm.cmd run build` (`krikbuzz-api`) | **PASS** (`prisma generate` v6.19.3 + `tsc`) |
| Unit, Contract, G1/G2 & CricAPI Tests | `npm.cmd test` (`krikbuzz-api`) | **PASS** (`5 passed (5)`, **22/22 tests**) |
| 50-Client WS Load & Replay Test | `npm.cmd run loadtest` (`krikbuzz-api`) | **PASS** (see metrics below) |
| Web Typecheck | `npm.cmd run typecheck` (`krikbuzz-web`) | **PASS** (0 errors) |
| Web Production Build | `npm.cmd run build` (`krikbuzz-web`) | **PASS** (23/23 routes compiled) |

## Vitest Breakdown (`22/22`)

- `tests/api.contract.test.ts` (7 tests) — Health, signup (`fan` only), login, RBAC, balls replay, predictions locking/settlement/leaderboard, chat rate limit & moderation, grounded Ask, admin simulator.
- `tests/cricket.test.ts` (6 tests) — Legal vs extra deliveries, overs math, run rate, strike rotation, scorecard aggregation, prediction bucketing.
- `tests/ai.test.ts` (4 tests) — Grounded commentary validator, template fallback, Ask refusal guards, moderation rules.
- `tests/scalingAndSummary.test.ts` (2 tests) — **G1** 2-instance WebSocket fan-out over shared pub/sub bus (`receivedA === receivedB === [1,2,3]`, zero duplicates); **G2** grounded 3-highlight innings summary generator.
- `tests/cricketData.test.ts` (3 tests) — CricketData.org adapter normalization, TTL cache hit protection, daily quota cap.

## 50-Client WebSocket Load Test & Reconnect Replay

```text
Clients connected:    50
Live balls emitted:   10 (seqs 6..15)
Total deliveries:     500
Latency p50:          44 ms
Latency p95:          69 ms
Latency max:          83 ms
Missing clients:      0
Duplicate clients:    0
Ordering errors:      0
Reconnect replay:     PASS (replayed seqs: 9,10,11,12,13,14,15,16,17,18,19)
SLA (<1000 ms):       PASS
```

## Live External API Checks

- **PostgreSQL 17:** Local database `krikbuzz` migrated (`0001_init`), seeded, and verified (`5017+` balls stored, `totalMatches: 4`).
- **Gemini (`gemini-3.5-flash-lite`):** Verified `OK (READY)` (note: `gemini-2.5-flash` returned HTTP 404 for new keys — updated default model).
- **Groq (`openai/gpt-oss-20b`):** Verified fallback ready (`HTTP 200`).
- **CricketData.org:** Verified live `currentMatches`, `match_scorecard`, and `countries` (cached 24h, `apikey` stripped from responses, graceful fallback when quota reached).

## Rubric Coverage

- **Mandatory M1–M7:** All PASS.
- **Good-to-Have G1 (Redis pub/sub across 2 WS instances):** Implemented in `src/services/wsPubSub.ts` (optional `REDIS_URL`, tested with 2 live `WsHub` instances).
- **Good-to-Have G2 (AI innings summary with 3 highlights):** Implemented in `src/domain/commentary.ts`, `src/services/simulator.ts`, `GET /api/matches/:id/summaries`, and `MatchCentre.tsx`.
- **Bonus — Offline PWA Scorecard:** Implemented (`manifest.webmanifest`, `sw.js` `krikbuzz-live-v2`, `offlineCache.ts`).
- **Bonus — Wicket Push Notifications:** Browser notification toggle + automatic `Notification` / `showNotification` trigger on live WS wicket & announcement events when permission is granted.
- **Bonus — Voice "Ask the Match":** Web Speech API (`SpeechRecognition`) mic input + optional spoken answer readout (`speechSynthesis`) inside `AskPanel.tsx`.
- **Scale Optimization:** Removed per-ball HTTP snapshot storm from `MatchCentre.tsx` (now updates scoreboard & `thisOver` directly from WS frames, throttling snapshot refresh strictly to wickets & milestones).
