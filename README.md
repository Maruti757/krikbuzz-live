# 🏏 Krikbuzz Live
### Real-Time Cricket Match Centre with AI

Krikbuzz Live is a mobile-first cricket platform built using the MERN stack, featuring real-time score updates, ball-by-ball commentary, AI-powered match insights, fan predictions, leaderboards, and live chat.

## ✨ Key Features

- **Live Scoreboard:** Real-time scores, wickets, overs and run rate.
- **Ball Simulator:** Always-live demo match with automated deliveries.
- **WebSockets:** Instant updates with sequence-based reconnection and replay.
- **Authentication:** Secure JWT login with Fan and Admin roles.
- **Predictions:** Over-based predictions with automatic scoring and leaderboard.
- **Fan Chat:** Real-time messaging with AI moderation and rate limiting.
- **AI Commentary:** Automatic ball-by-ball commentary.
- **Ask the Match:** AI answers grounded in stored match statistics.
- **PWA:** Offline scorecard, wicket notifications and voice-based Q&A.
- **Scalability:** Optional Redis Pub/Sub support.

## 🛠️ Tech Stack

| Component | Technology |
|---|---|
| Frontend | React, Vite, Tailwind CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Real-time | Native WebSockets (`ws`) |
| Authentication | JWT, bcrypt |
| AI | Gemini / OpenAI / Groq / OpenRouter |
| Scaling | Redis Pub/Sub |
| PWA | Service Workers |

## 📂 Project Structure

```text
krikbuzz-live/
├── frontend/
├── backend/
├── .vscode/
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## 🚀 Getting Started

**Prerequisites:** Node.js 20+, MongoDB and Git.

1. Clone the repository:

```bash
git clone https://github.com/YOUR_USERNAME/krikbuzz-live.git
cd krikbuzz-live
```

2. Configure environment variables:

```bash
cp .env.example .env
```

3. Install dependencies:

```bash
npm run install:all
```

4. Start the application:

```bash
npm run dev
```

**Local URLs:**
- Frontend: http://localhost:5173
- Backend: http://localhost:4000
- Health Check: http://localhost:4000/api/health
- WebSocket: `ws://localhost:4000/ws?matchId=demo&since=0`

## 🔌 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Server health |
| POST | `/api/auth/signup` | User registration |
| POST | `/api/auth/login` | User login |
| GET | `/api/matches` | List matches |
| GET | `/api/matches/:id/balls?since=0` | Ball history |
| POST | `/api/matches/:id/predictions` | Submit prediction |
| GET | `/api/matches/:id/leaderboard` | Leaderboard |
| POST | `/api/matches/:id/chat` | Fan chat |
| POST | `/api/matches/:id/ask` | Ask the Match |
| POST | `/api/matches/:id/simulate` | Admin simulation |

## 🧪 Testing

Run the automated test suite:

```bash
npm test
```

Includes scorecard calculations, authentication, prediction scoring, AI guardrails, API contracts, 50-client WebSocket broadcasting and reconnect replay tests.

## 🏗️ Production

```bash
npm run build
npm start
```

## 📜 License

Developed for educational, demonstration and portfolio purposes.

---

**Krikbuzz Live — Every Ball. Every Moment. Live.** 🏏
