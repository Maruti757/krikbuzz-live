> **VS Code Folder Layout:** rontend/ (React + Vite + Tailwind PWA) and ackend/ (Express + MongoDB + WebSockets + AI).
> Open this folder in VS Code, run 
pm run install:all, then 
pm run dev (or press Ctrl+Shift+B to launch both via .vscode/tasks.json).

# Krikbuzz Live · Real-Time Cricket Match Centre with AI (MERN)

A mobile-first, real-time cricket match centre built with **MongoDB, Express, React, and Node.js (MERN)**, native **WebSockets (`ws`)**, optional **Redis pub/sub** multi-instance fan-out, and grounded **AI commentary, moderation, innings summaries, and "Ask the Match" Q&A**.

## Quick Start

### Prerequisites
- Node.js 20+ (tested on v22.14.0)
- MongoDB running locally on `mongodb://127.0.0.1:27017` (or set `MONGODB_URI`)
- *(Optional)* Redis (`REDIS_URL`) for multi-instance WebSocket scaling (G1)
- *(Optional)* `GEMINI_API_KEY` or `OPENAI_API_KEY` (works with OpenAI, Groq, OpenRouter) — built-in grounded deterministic engines run automatically when no key is set.

### 1. Configure environment
```bash
cp .env.example .env
```

### 2. Install & Run
```bash
npm run install:all
npm run dev
```
- **Web App (React + Vite)**: http://localhost:5173
- **API & WebSocket Server**: http://localhost:4000
- **Live WS endpoint**: `ws://localhost:4000/ws?matchId=demo&since=0`

### 3. Default Admin Account
Seeded automatically on startup (configurable via `.env`):
- **Email**: `admin@krikbuzz.live`
- **Password**: `Admin@123`

Public signups are **always** assigned the `fan` role server-side.

### 4. Production Build & Single-Server Start
```bash
npm run build
npm start
```
The Express server serves the built React PWA directly from `frontend/dist`.

### 5. Automated Tests
Runs unit tests (scorecard math, prediction scoring, moderation, QA guardrails) and the full API contract + **50-client <1s WebSocket fan-out** + **reconnect replay** suite using an isolated in-memory MongoDB:
```bash
npm test
```

---

## Required API & WebSocket Contract

| Method / Protocol | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | `{ "status": "ok", ... }` |
| `POST` | `/api/auth/signup` | `{ email, password, name }` → `{ token, user }` (`role: "fan"` enforced) |
| `POST` | `/api/auth/login` | `{ email, password }` → `{ token, user }` |
| `GET` | `/api/matches` | List matches with live scoreboard summary |
| `GET` | `/api/matches/:id` | Full match metadata + ball-accurate scorecard |
| `GET` | `/api/matches/:id/balls?since=<seq>` | `{ balls: [...] }` every ball with `seq > since` |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Replays missed balls in order before live `{ "type": "ball", "seq": ... }` |
| `POST` | `/api/matches/:id/predictions` | Auth required. `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`). Locked when over starts; 1 per fan per over (`409`). |
| `GET` | `/api/matches/:id/leaderboard` | Live ranked prediction leaderboard (10 exact / 3 adjacent) |
| `POST` | `/api/matches/:id/chat` | Auth required. `{ text }`. 5 msgs / 10s (`429`); AI moderation blocks abuse (`422`). |
| `POST` | `/api/matches/:id/ask` | `{ question }` → `{ answer, grounded, source }` strictly from stored data |
| `POST` | `/api/matches/:id/simulate` | **Admin only** (`401`/`403` otherwise). Supports `ball`, `over`, `reset`. |

---

## Features Implemented

### Mandatory (M1–M7)
- **M1 Auth & Roles**: bcrypt + JWT Bearer auth; `fan` and `admin` roles strictly enforced on the server.
- **M2 Live Feed & Data Model**: Every delivery persisted with a strictly increasing unique `(matchId, seq)` index. Pure ball-accurate scorecard (legal balls only for overs, wides excluded from balls faced, byes/leg-byes excluded from bowler runs, exact CRR/RRR/strike rate/economy/FOW).
- **M3 Realtime**: Native `ws` hub with `perMessageDeflate: false` fans out every ball to 50+ connected fans well within 1s. Reconnecting clients send `?since=<lastSeq>` and receive missed balls in ascending `seq` order before buffered live events.
- **M4 Predictions**: Next-over runs bucket (`0-5`, `6-10`, `11+`), locked the moment the over begins, unique DB index prevents double predictions, automatic scoring on over completion (10 exact / 3 adjacent), live leaderboard updates via WS.
- **M5 Fan Chat**: Realtime broadcast per match, sliding-window rate limit (5 messages / 10 seconds → HTTP 429), AI + obfuscation-aware moderation blocking abuse with HTTP 422.
- **M6 AI Features**:
  - One-line ball commentary generated asynchronously from delivery JSON only — **never blocks** live feed fan-out.
  - "Ask the Match" grounded strictly on computed match fact sheet with post-generation number verification and explicit refusal for unanswerable questions.
- **M7 Product Quality**: Mobile-first responsive layout (sticky bottom tab nav on mobile, 3-column dashboard on desktop), loading/empty/error states, ARIA live regions, keyboard focus rings.

### Good to Have & Bonus
- **G1 Redis Pub/Sub Scaling**: Built into `backend/src/services/wsHub.js`; set `REDIS_URL` to scale WebSocket fan-out across multiple Node instances automatically.
- **G2 AI Innings Summaries**: Automatically generates an innings summary with 3 highlights when each innings concludes.
- **Bonus — Offline PWA**: `manifest.json` + service worker (`sw.js`) caches app shell and latest scorecard snapshot; falls back to `localStorage` cache offline.
- **Bonus — Wicket Push Notifications**: Opt-in browser `Notification` API alert toggle in the header.
- **Bonus — Voice "Ask the Match"**: Microphone button powered by Web Speech API (`en-IN`).

---

## Walkthrough Q&A

### 1. How does a reconnecting fan get missed balls without gaps or duplicates?
1. The client (`useMatchSocket.js`) tracks the highest `seq` seen in `lastSeqRef`.
2. On disconnect/reconnect, it connects to `/ws?matchId=demo&since=<lastSeq>`.
3. On the server (`wsHub.js`), the socket enters `replaying = true`. Any live balls broadcast during the MongoDB replay query are placed in a per-client `buffer` rather than sent directly.
4. Once `Ball.find({ matchId, seq: { $gt: since } }).sort({ seq: 1 })` finishes streaming, the server sorts and flushes buffered balls strictly where `seq > client.lastSentSeq`, then emits `replay_complete` and sets `replaying = false`.
5. This guarantees **in-order, gap-free, duplicate-free** catch-up.

### 2. How do you stop the AI from inventing stats?
- **Structured fact sheet**: `answerMatchQuestion` builds a compact JSON snapshot from `buildMatchScorecard()` and passes ONLY that data to the LLM with `temperature: 0`.
- **Pre-LLM refusal filter**: Questions about unrecorded facts (weather, salaries, net worth, ball speed, career stats, win odds) are refused immediately.
- **Post-LLM number verification guardrail**: Every numeric token in the LLM output is checked against the set of numbers present in the serialized fact sheet. If any unverified number appears, the response falls back to our deterministic grounded answer engine.
- **Non-blocking commentary**: Ball commentary is generated after the ball is already persisted and broadcast, and only receives fields of that single delivery.

### 3. What breaks first at 100,000 concurrent fans?
1. **Single-process WebSocket fan-out & memory**: One Node event loop calling `JSON.stringify` and `ws.send` across 100k sockets saturates CPU and memory (~20–40 KB/socket). **Fix**: Horizontal sharding behind an L4/L7 LB with Redis Pub/Sub (or Kafka/NATS) across N gateway nodes, pre-serializing the JSON payload once per broadcast.
2. **Reconnect "thundering herd" on MongoDB**: If a tower blip drops 20k fans simultaneously, 20k `Ball.find({ seq: { $gt: since } })` queries hit MongoDB. **Fix**: Cache the recent ball log per match in Redis Streams / ring buffer in memory so 99% of replays never touch MongoDB.
3. **In-memory rate limiter**: `rateLimit.js` stores sliding windows per process, which drifts across multiple replicas. **Fix**: Move chat rate-limit buckets to Redis atomic Lua scripts / sorted sets.
4. **LLM API rate limits & latency**: Generating per-ball commentary or answering 10k fans asking "who is top scorer?" hits provider quotas. **Fix**: Generate ball commentary **once per delivery** (already done!), and cache identical "Ask the match" answers keyed by `(matchId, lastSeq, normalizedQuestion)`.
#   k r i k b u z z - l i v e  
 