# Krikbuzz Live

**Tagline:** *Feel the Game. Live!*

Mobile-first live cricket match centre with AI commentary, next-over predictions, grounded *Ask the Match* Q&A, moderated real-time fan chat, and an offline-ready PWA scorecard.

> **Disclaimer:** All teams, players, venues, schedules, and scores are fictional and clearly labelled **"Simulated"**. There is no video streaming.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Web** (`krikbuzz-web`) | Next.js (App Router), React, TypeScript, Tailwind CSS v4, native `WebSocket`, Service Worker PWA |
| **API** (`krikbuzz-api`) | Node.js LTS, Express 5, TypeScript, `ws` (native WebSockets), Zod, JWT, `bcrypt`, Helmet, CORS, rate limiting |
| **Database** | PostgreSQL with Prisma ORM & SQL migrations (`0001_init`) |
| **AI** | Gemini (`gemini-3.5-flash-lite` primary) behind `AiClient` adapter, Groq (`openai/gpt-oss-20b`) fallback, strict ball-data validation, grounded 3-highlight innings summaries & template fallback |
| **Scale-out** | Optional **Redis pub/sub** (`REDIS_URL` via `ioredis`) for multi-instance WebSocket fan-out (G1) |
| **Tests** | Vitest, Supertest, 50-client simultaneous WebSocket & reconnect replay load script |
| **Hosting** | Vercel (web), Render (API), Neon (PostgreSQL) |

---

## Repository Structure

```text
krikbuzz-live/
├── krikbuzz-api/          # Express + ws + Prisma PostgreSQL API
│   ├── prisma/            # Schema, SQL migration 0001_init, seed.ts
│   ├── scripts/           # load-test-ws.ts (50-client WS & replay test)
│   ├── src/
│   │   ├── config/        # Zod-validated env loader
│   │   ├── domain/        # Pure cricket rules, Ask the Match, commentary & moderation
│   │   ├── lib/           # Store interface, PrismaStore, InMemoryStore, seed data
│   │   ├── middleware/    # JWT auth/RBAC, rate limits, error handler
│   │   └── services/      # AuthService, WsHub, MatchSimulator, MatchService
│   └── tests/             # Unit & API/WS contract tests
├── krikbuzz-web/          # Next.js App Router mobile-first PWA
│   ├── public/            # krikbuzz-logo.svg, icon-192.png, icon-512.png, favicon.ico, manifest, sw.js
│   └── src/
│       ├── app/           # /, /login, /signup, /matches, /match/[id], /profile, /admin
│       ├── components/    # MatchCentre, ScorecardView, PredictPanel, LeaderboardPanel, ChatPanel, AskPanel
│       └── lib/           # API client, AuthContext, offline snapshot cache, types
├── docs/                  # API.md, ARCHITECTURE.md, TEST_RESULTS.md
└── render.yaml            # Render deployment blueprint
```

---

## Local Development

### 1. Start the API (`krikbuzz-api`)

```bash
cd krikbuzz-api
cp .env.example .env
# Fill in DATABASE_URL (Neon/Postgres), JWT_SECRET (32+ chars), ADMIN_EMAIL, ADMIN_PASSWORD
# (For quick offline testing without Postgres, set USE_IN_MEMORY_STORE=true)
npm install
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
npm run dev
```

API runs on `http://localhost:4000` and WebSocket on `ws://localhost:4000/ws`.

### 2. Start the Web App (`krikbuzz-web`)

```bash
cd krikbuzz-web
cp .env.example .env.local
# NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
npm install
npm run dev
```

Web app runs on `http://localhost:3000`.

### 3. Tests, Typecheck, Build & 50-Client WS Load Test

```bash
cd krikbuzz-api
npm run typecheck
npm test
npm run build
npm run loadtest
npm audit

cd ../krikbuzz-web
npm run typecheck
npm run build
npm audit
```

---

## Publishing to GitHub & Deploying (Vercel + Render + Neon)

> **Security Note:** Rotate any API keys previously pasted in chat (Gemini, Groq, CricketData.org) before publishing or configuring cloud env vars. Never commit `.env` or `.env.local`.

### Publish to GitHub

```bash
git status
# Create an empty repository on GitHub (e.g. krikbuzz-live), then:
git remote add origin https://github.com/<your-username>/krikbuzz-live.git
git branch -M main
git push -u origin main
```

### Deploy Stack

1. **Neon (Database):** Create a free PostgreSQL project on Neon and copy `DATABASE_URL` (`?sslmode=require`). Monitor Neon free compute hours since the simulator writes one delivery every 2.8 seconds (pausing simulator from `/admin/dashboard` when idle saves compute).
2. **Render (API):** Connect the GitHub repo using [render.yaml](render.yaml). Set env vars: `DATABASE_URL`, `FRONTEND_ORIGIN` (your Vercel URL), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optional `GEMINI_API_KEY`, `GROQ_API_KEY`, `CRICAPI_KEY`, `REDIS_URL`.
   - **Render Free Tier Sleep:** Render free services spin down after ~15 min of inactivity. Configure an external uptime monitor (e.g. UptimeRobot or cron-job.org) to ping `GET /api/health` every 10 minutes during demos.
3. **Vercel (Web):** Import the GitHub repo with Root Directory set to `krikbuzz-web`. Set `NEXT_PUBLIC_API_BASE_URL` to your Render API URL (no trailing slash). Deploy.

---

## Security Highlights

- Passwords validated (8–72 chars) and hashed with `bcrypt` (cost 10).
- JWT signed HS256 with `JWT_SECRET` enforced to be 32+ characters in production.
- Roles (`fan` / `admin`) stored and enforced strictly on the server; `/api/auth/signup` ignores any client-supplied role and always creates `fan`.
- Zod validation on every request body, JSON body limit `64kb`, Helmet security headers, strict CORS allowlist matching `FRONTEND_ORIGIN`.
- Rate limiting on `/api/auth/*`, `/api/matches/:id/ask`, and an exact **5 messages / 10 s sliding window** on `/api/matches/:id/chat` (`429`).
- Chat messages are moderated before persistence (`422` for abuse) and rendered strictly as plain text in React (no `dangerouslySetInnerHTML`).
- Secrets are never committed to Git (`.env` files ignored).

---

## Test Logins (Local Preview)

> Set your own strong password in production (`ADMIN_EMAIL` / `ADMIN_PASSWORD` env vars). Never use demo passwords on public deployments.

- **Fan account:** Sign up directly at `/signup/fan` (creates `role: "fan"` strictly on the server).
- **Admin account (seeded automatically from env vars):** Configured via `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `krikbuzz-api/.env` (see [krikbuzz-api/.env.example](krikbuzz-api/.env.example)). Local dev default example: `admin@krikbuzz.local` / value of `ADMIN_PASSWORD`.

---

## Feature Status

| Area | Requirement | Status |
| --- | --- | --- |
| **M1** | Auth & server-enforced roles (`fan` / `admin`) | ✅ Complete |
| **M2** | Sequenced live feed, atomic Postgres persistence, legal-ball overs & run rate | ✅ Complete |
| **M3** | Native `ws` fan-out (`<1s` for 50 clients) + gapless replay (`?since=<seq>`) | ✅ Complete (`p50: 44ms`, `max: 83ms`) |
| **M4** | Next-over predictions (`0-5`, `6-10`, `11+`), lock, no duplicates, scoring (`10`/`3`/`0`), leaderboard | ✅ Complete |
| **M5** | Realtime fan chat, `5 msg / 10s` rate limit (`429`), AI + rule moderation (`422`) | ✅ Complete |
| **M6** | Batched non-blocking AI commentary with validator + deterministic *Ask the Match* (refuses unknowns) | ✅ Complete |
| **M7** | Responsive mobile-first UI (Emerald / Soft White / Tangerine / Deep Green), loading/empty/error states, a11y | ✅ Complete |
| **G1** | Multi-instance WebSocket scaling via Redis pub/sub (`REDIS_URL` optional) | ✅ Complete (unit-tested across 2 hubs) |
| **G2** | AI innings summary with 3 grounded highlights at innings end | ✅ Complete (verified live with Gemini) |
| **Bonus** | Offline scorecard PWA (`manifest.webmanifest`, `sw.js` `krikbuzz-live-v2`, `offlineCache.ts`) | ✅ Complete |
| **Bonus** | Wicket browser notifications (permission toggle + auto-trigger on live WS wickets & admin broadcasts) | ✅ Complete |
| **Bonus** | Voice *Ask the Match* (Web Speech API mic input + optional Read Aloud) | ✅ Complete |
| **Extra** | Redesigned public landing page, `/auth` selector, full `/admin/dashboard` control centre & quota-safe CricketData.org proxy | ✅ Complete |

---

## AI Usage Log

| Feature | Provider / Model | Grounding & Fallback |
| --- | --- | --- |
| Ball-by-ball commentary (batch of 36) | **Gemini** `gemini-3.5-flash-lite` (primary) → **Groq** `openai/gpt-oss-20b` (fallback) | `validateCommentaryLine()` verifies wickets, boundaries (`4`/`6`), extras (`wide`/`no-ball`), and batter/bowler name; falls back to `templateCommentary()`. |
| Innings summary (3 highlights) | **Gemini** `gemini-3.5-flash-lite` → **Groq** `openai/gpt-oss-20b` | Prompt receives exact innings JSON only; validates length/count/totals; falls back to `buildTemplateInningsSummary()`. |
| Chat moderation | Regex rules first → **Gemini** / **Groq** pass | Blocks abuse/hate/spam with HTTP `422`; fails safe to deterministic rules when AI is unavailable. |
| *Ask the Match* Q&A | **Deterministic TypeScript** (zero LLM arithmetic) | Computes every stat directly from stored `Ball` rows; explicitly refuses out-of-scope questions. |
| AI prediction hint | Deterministic recent-over pace engine | Suggests `0-5`, `6-10`, or `11+` from completed overs with rationale. |

---

## Further Documentation

- [docs/API.md](docs/API.md) — Complete REST & WebSocket contract
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Replay algorithm, AI hallucination guardrails, and 100k-fan scaling analysis
- [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md) — Recorded test suite, 50-client WS load test, and `npm audit` results
