# Krikbuzz Live — API Contract

Base URL (local): `http://localhost:4000`
WebSocket URL (local): `ws://localhost:4000/ws`

Authentication uses `Authorization: Bearer <token>`. Missing/invalid tokens return `401`; insufficient role returns `403`.

---

## REST Endpoints

### Health
- **`GET /api/health`**
  - Response `200`: `{"status":"ok"}`

### Auth
- **`POST /api/auth/signup`**
  - Body: `{ "name": string (2–60), "email": string, "password": string (8–72) }`
  - Always creates a `fan` user (any supplied `role` is ignored server-side).
  - Response `201`: `{ "token": string, "user": { "id", "email", "name", "role": "fan" } }`
  - Errors: `400` validation, `409` duplicate email, `429` rate limit.

- **`POST /api/auth/login`**
  - Body: `{ "email": string, "password": string }`
  - Single login endpoint for both `fan` and `admin`.
  - Response `200`: `{ "token": string, "user": { "id", "email", "name", "role" } }`
  - Errors: `401` invalid credentials.

- **`GET /api/auth/me`** *(Bearer required)*
  - Response `200`: `{ "user": { "id", "email", "name", "role" } }`

### Matches & Live Feed
- **`GET /api/matches?status=live|upcoming|completed`**
  - Response `200`: `{ "matches": MatchSummary[] }`
  - Every match includes `"simulated": true`.

- **`GET /api/matches/:id/balls?since=<seq>`**
  - Returns all persisted balls with integer `seq > since` sorted ascending.
  - Response `200`: `{ "balls": BallEvent[] }`

- **`GET /api/matches/:id/snapshot`** *(optional Bearer)*
  - Returns complete scoreboard, current batters/bowler, this-over strip, recent balls, full batting/bowling/extras/fall-of-wickets scorecards, open next-over prediction window + AI suggestion bucket, leaderboard, recent chat, and (if authenticated) caller's predictions.
  - Never exposes planned future balls.
  - Cached client-side & in Service Worker for offline mobile scorecard viewing.

### Predictions & Leaderboard
- **`POST /api/matches/:id/predictions`** *(Bearer required)*
  - Body: `{ "innings": 1|2, "over": 1..20, "bucket": "0-5" | "6-10" | "11+" }`
  - Only the exact **next over** (not yet started) is open.
  - Unique constraint `(userId, matchId, cycle, innings, over)`.
  - Scoring: `10` points exact bucket, `3` points adjacent bucket, `0` otherwise (over runs include extras).
  - Response `201`: `{ "prediction": PredictionRecord }`
  - Errors: `401` unauthenticated, `409` locked/late/duplicate over.

- **`GET /api/matches/:id/leaderboard`**
  - Tie-break order: `points DESC`, `exactHits DESC`, `userId ASC`.
  - Response `200`: `{ "leaderboard": LeaderboardEntry[] }`

- **`GET /api/me/predictions`** *(Bearer required)*
  - Response `200`: `{ "totalPoints", "exactHits", "totalPredictions", "predictions": PredictionRecord[] }`

### Chat
- **`POST /api/matches/:id/chat`** *(Bearer required)*
  - Body: `{ "text": string (1–280) }`
  - Rate limit: exact sliding window **5 messages per 10 seconds** per `(user, match)` → HTTP **`429`**.
  - Moderation: rules + optional Gemini/Groq check blocks profanity/slurs/threats/spam → HTTP **`422`**.
  - Response `201`: `{ "message": ChatMessage }` (also broadcast over WS to room).

### Ask the Match (AI)
- **`POST /api/matches/:id/ask`**
  - Body: `{ "question": string (2–240) }`
  - Deterministic server-side calculation from stored match/ball rows. Refuses unanswerable questions.
  - Response `200`: `{ "answer": string, "grounded": boolean, "refused": boolean, "category": string, "facts": object }`

### Admin Simulator Control
- **`GET /api/matches/:id/simulate`** *(Admin Bearer required)*
  - Returns running state, `lastSeq`, `cycle`, `innings`, `over`, `heartbeatAt`, `plannedBufferSize`, `connectedClients`, and AI provider daily quota status.
- **`POST /api/matches/:id/simulate`** *(Admin Bearer required; `403` for fan)*
  - Body (optional): `{ "action": "start" | "stop" | "step" }`
  - Response `200`: `{ "simulator": SimulatorStatus }`

---

## WebSocket Contract

- **URL:** `WS /ws?matchId=<id>&since=<seq>`
- **Ball frame:**
  ```json
  {
    "type": "ball",
    "matchId": "demo",
    "seq": 42,
    "cycle": 1,
    "innings": 1,
    "over": 7,
    "ballInOver": 4,
    "legal": true,
    "runsBat": 4,
    "extrasRuns": 0,
    "extraType": null,
    "totalRuns": 4,
    "isWicket": false,
    "wicketType": null,
    "batter": "Aarav Kulkarni",
    "nonStriker": "Vikram Nair",
    "bowler": "Rahul Sinha",
    "dismissed": null,
    "teamBatting": "DEC",
    "scoreRuns": 58,
    "scoreWickets": 2,
    "scoreLegalBalls": 40,
    "overs": "6.4",
    "runRate": 8.7,
    "commentary": "...",
    "commentarySource": "template",
    "createdAt": "2026-12-24T11:30:00.000Z"
  }
  ```
- **Other server frames:**
  - `ready`: emitted after missed replay + buffer flush complete (`lastSentSeq`, `replayedCount`).
  - `milestone`: emitted on over completion, innings end, or match end.
  - `chat`: live moderated chat message for the match room.
  - `leaderboard`: emitted when predictions settle at end of an over.
  - `simulator`: emitted when admin starts/stops simulator.
