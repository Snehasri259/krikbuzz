# Krikbuzz Live — Recorded Test, Load & Audit Results

Recorded on `2026-12-24` on Windows (Node `v24.11.1`, npm `11.6.2`).

> **Database note:** Local PostgreSQL / Docker was not installed on this build machine. Prisma schema validation and client generation ran against PostgreSQL (`prisma validate` + `prisma generate` v6.19.3). All automated unit, API/WS contract, and 50-client load tests ran against the transactional `InMemoryStore`, which enforces identical unique constraints, sequencing, prediction settlement, and atomic commit semantics as `PrismaStore`. Before going live, run `npx prisma migrate deploy && npm run prisma:seed` against your Neon PostgreSQL `DATABASE_URL`.

---

## 1. Backend Validation, Typecheck & Build (`krikbuzz-api`)

- **`npx prisma validate`**: **PASS** (`The schema at prisma\schema.prisma is valid`)
- **`npx prisma generate`**: **PASS** (`Generated Prisma Client v6.19.3`)
- **`npm run typecheck`** (`tsc --noEmit`): **PASS** (0 errors)
- **`npm run build`** (`prisma generate && tsc`): **PASS** (0 errors)

---

## 2. Backend Unit & Contract Tests (`vitest run`)

**Result:** `Test Files 3 passed (3)` · `Tests 17 passed (17)` (Duration `46.10s`)

- `tests/cricket.test.ts` (**6 passed**):
  - Formats overs and computes run rate using legal balls only
  - Scores predictions accurately (10 exact, 3 adjacent, 0 far)
  - Computes AI suggestion bucket from recent completed overs
  - Handles wides, no-balls, wickets, innings transition, target, and forever loop
  - Plans batch of 36 deliveries and builds accurate scorecard
  - Opens only the next over for predictions
- `tests/ai.test.ts` (**4 passed**):
  - Accepts grounded commentary and rejects hallucinated boundaries/wickets/wides
  - Computes exact score, run rate, top scorer, top bowler, previous over, and extras
  - Refuses unanswerable questions instead of inventing facts
  - Chat moderation rules allow friendly banter and block abuse/spam
- `tests/api.contract.test.ts` (**7 passed**):
  - `GET /api/health` returns `{"status":"ok"}`
  - **M1:** Signup creates `fan` only (ignores client `role`), login works for fan & admin, RBAC enforced (`401` unauthenticated, `403` fan, `200` admin)
  - **M2 & M3:** Sequential balls persist, replay via REST `?since=` and WS `?since=` without duplicates or gaps
  - **M4:** Next-over predictions lock, reject late/duplicate picks (`409`), settle points when over completes, and rank leaderboard
  - **M5:** Chat enforces abuse moderation (`422`) and exact 5 messages / 10 s rate limit (`429`)
  - **M6:** Ask the Match returns grounded score and refuses unknown questions
  - Planned future balls are never exposed in API responses

---

## 3. 50-Client WebSocket Load & Reconnect Replay Test (`npm run loadtest`)

```text
=== KRIKBUZZ 50-CLIENT WEBSOCKET LOAD TEST REPORT ===
Clients connected:    50
Live balls emitted:   10 (seqs 6..15)
Total deliveries:     500
Latency p50:          60 ms
Latency p95:          114 ms
Latency max:          129 ms
Missing clients:      0
Duplicate clients:    0
Ordering errors:      0
Reconnect replay:     PASS (replayed seqs: 9,10,11,12,13,14,15,16,17,18,19)
SLA (<1000 ms):       PASS
```

---

## 4. Frontend Typecheck & Production Build (`krikbuzz-web`)

- **`npm run typecheck`** (`tsc --noEmit`): **PASS** (0 errors)
- **`npm run build`** (`next build`, Next.js `15.5.31`): **PASS** (0 errors, compiled in `2.7min`, static pages `9/9`)

| Route | Size | First Load JS |
| --- | --- | --- |
| `/` | `5.52 kB` | `112 kB` |
| `/_not-found` | `996 B` | `104 kB` |
| `/admin` | `4.49 kB` | `111 kB` |
| `/login` | `3.5 kB` | `110 kB` |
| `/match/[id]` *(dynamic)* | `12.4 kB` | `119 kB` |
| `/matches` | `3.99 kB` | `111 kB` |
| `/profile` | `4.12 kB` | `111 kB` |
| `/signup` | `3.71 kB` | `111 kB` |
| Shared JS | — | `103 kB` |

Generated PWA assets in `krikbuzz-web/public/`:
- `krikbuzz-logo.svg` (exact SVG from spec)
- `icon.svg`, `icon-192.png` (`3,154 B`), `icon-512.png` (`21,640 B`), `apple-touch-icon.png` (`3,225 B`), `favicon.ico` (`271 B`)
- `manifest.webmanifest`, `sw.js` (caches app shell + match snapshots network-first for offline scorecard viewing)

---

## 5. `npm audit --omit=dev` Summary (What Remains)

No automated `--force` major upgrades were applied blindly so lockfiles remain compatible and tested.

### `krikbuzz-api` — 5 high severity (all require breaking major bumps)
- **`zod <4.6.6`** (GHSA-mrhx-c7xc-m3w5, memory exhaustion on oversized constrained collections): fix requires `zod@4.6.7` (major). *Mitigation:* Express enforces `64kb` max JSON body size and every schema sets explicit `min`/`max` length bounds.
- **`deepmerge-ts <8.0.0`** & **`effect <=3.22.0`** via **`@prisma/config`** / **`prisma 6.19.3`**: fix requires `prisma@8.0.1` (major). *Impact:* build/CLI config tooling only (not invoked during normal HTTP/WS request handling).

### `krikbuzz-web` — 2 vulnerabilities (1 moderate, 1 high; requires breaking major bump)
- **`postcss <=8.5.22`** bundled inside **`next@15.5.31`**: fix requires `next@16.5.3` (major). *Impact:* build-time CSS processing only; we do not process untrusted user CSS or user-supplied `sourceMappingURL` comments.

---

## 6. Pending External Verification (Requires Live Accounts / Keys)

To finish final public launch:
1. Create a **Neon** PostgreSQL database → set `DATABASE_URL` → run `npx prisma migrate deploy && npm run prisma:seed`.
2. Deploy `krikbuzz-api` to **Render** (Blueprint `render.yaml`) with `DATABASE_URL`, `FRONTEND_ORIGIN`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optional `GEMINI_API_KEY` / `GROQ_API_KEY`.
3. Add a free uptime ping (every 10 min) to `GET /api/health` so Render free tier stays warm during demos.
4. Deploy `krikbuzz-web` to **Vercel** (root directory `krikbuzz-web`) with `NEXT_PUBLIC_API_BASE_URL` pointing to the Render API.
5. Re-run `LOADTEST_WS_URL=wss://<your-render-api>/ws?matchId=demo npm run loadtest` against the public deployment and verify offline scorecard on a phone after opening `/match/demo`.
