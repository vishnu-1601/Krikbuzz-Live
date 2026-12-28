# Krikbuzz Live — Live Cricket Match Centre

[![Build](https://img.shields.io/badge/build-Vite%20production%20build-646CFF)](https://vite.dev/)
[![Client](https://img.shields.io/badge/client-React%2019-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Server](https://img.shields.io/badge/server-Node.js%20%7C%20Express-339933?logo=nodedotjs&logoColor=white)](https://expressjs.com/)
[![Database](https://img.shields.io/badge/data-Supabase-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![License](https://img.shields.io/badge/license-not%20specified-lightgrey)](#license)

**Follow a cricket match live with a real-time scoreboard, ball feed, fan interaction, predictions, and AI-assisted match insights.**

## Overview & Key Features

Krikbuzz Live is a full-stack, mobile-first cricket match centre. The React dashboard reads match data through an Express API and receives live match events over Socket.IO. Supabase provides persistence and authentication, while Google Gemini powers match-grounded questions, summaries, and chat moderation.

- **Live match centre:** scoreboard, ball-by-ball feed, key moments, player statistics, match statistics, and win-probability/insight panels.
- **Live updates:** Socket.IO broadcasts ball events, commentary, match state, chat, prediction scoring, leaderboard updates, and innings summaries.
- **Reconnect recovery:** clients send their last received sequence number and can replay missed ball events after reconnecting.
- **Fan accounts:** email/password signup and login with `fan` and `admin` roles.
- **Fan interaction:** match chat, over-run predictions, and a points leaderboard.
- **AI match assistance:** ask questions grounded in match data and request innings summaries using Google Gemini.
- **Admin simulator controls:** start, pause, reset, step, and adjust the demo match simulator.
- **Chat safeguards:** message validation, Gemini moderation, and an in-memory limit of five messages per user per ten seconds.

## Tech Stack & Architecture

| Layer | Technologies | Responsibility |
| --- | --- | --- |
| Frontend | React 19, Vite 6, Tailwind CSS 4, Lucide React | Responsive match dashboard and UI components |
| Live client | Socket.IO Client 4 | Subscribe to live match events and replay updates |
| Backend | Node.js, Express 4 | REST API, authentication middleware, and simulator orchestration |
| Realtime | Socket.IO 4 and `ws` | Socket.IO event delivery and raw WebSocket support at `/ws` |
| Data and auth | Supabase JS, Supabase Auth, PostgreSQL | Profiles, matches, ball events, chat, and predictions |
| AI | Google GenAI SDK | Match Q&A, innings summaries, commentary/moderation workflows |
| Validation | Zod | Request payload validation |

### Request and event flow

1. The browser loads match state and other resources through `/api` endpoints.
2. The Express server reads and writes authoritative records in Supabase.
3. The match simulator advances the `demo` match, persists ball events, and publishes updates through the socket hub.
4. The client joins a match room and receives live events. On reconnect, it supplies its last sequence number to recover missed balls.
5. AI features build their answers and summaries from match snapshots rather than an unrelated general match feed.

```text
React + Vite dashboard
   | HTTP (/api)                  | Socket.IO
   v                              v
Express API ----------------> Socket.IO hub
   |                              ^
   | Supabase                     | simulator events
   v                              |
Supabase (Auth + PostgreSQL) <--- Match simulator
   ^
   |
Google Gemini (match Q&A, summaries and moderation)
```

## Prerequisites & Installation

- Node.js and npm
- A Supabase project
- A Google Gemini API key for AI-assisted features

### 1. Clone the repository

```bash
git clone <repository-url>
cd <repository-directory>
```

### 2. Install dependencies

The repository has root, server, and client npm projects. Install each dependency set:

```bash
npm ci
npm ci --prefix server
npm ci --prefix client
```

### 3. Configure environment variables

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

On Windows PowerShell, use:

```powershell
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env
```

Fill in the server credentials and verify the client API/socket URLs. See [Configuration](#configuration).

### 4. Initialize Supabase

Run the SQL migrations in filename order in the Supabase SQL editor:

```text
supabase/migrations/001_initial_schema.sql
supabase/migrations/002_update_prediction_buckets.sql
```

The initial migration creates the application tables, policies, indexes, and the `demo` match. The follow-up migration updates prediction bucket constraints to match the application scoring buckets.

### 5. (Optional) Create or update an admin account

Set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_USERNAME` in `server/.env` using your own values. Do not commit or share the real admin password, then run:

```bash
npm run seed:admin
```

### 6. Start the application

```bash
npm run dev
```

Default local addresses:

| Service | URL |
| --- | --- |
| Vite client | `http://localhost:5173` |
| Express API and Socket.IO | `http://localhost:4000` |
| API health check | `http://localhost:4000/api/health` |

> [!NOTE]
> The root development script starts the server and client concurrently. The server starts the demo match simulator during startup; valid Supabase credentials and the migrations are therefore required for normal match operation.

## Configuration

### Server — `server/.env`

| Variable | Required | Description | Example |
| --- | --- | --- | --- |
| `PORT` | No | HTTP server port; defaults to `4000`. | `4000` |
| `CLIENT_ORIGIN` | Yes for browser access | Allowed client origin for CORS and socket connections. | `http://localhost:5173` |
| `SUPABASE_URL` | Yes | Supabase project URL. | `https://your-project.supabase.co` |
| `SUPABASE_ANON_KEY` | Yes for auth flows | Supabase public/anon key used by user-facing auth calls. | `your-anon-key` |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-only key used for trusted database operations. | `your-service-role-key` |
| `GEMINI_API_KEY` | Yes for Gemini features | Google Gemini API key. | `your-gemini-api-key` |
| `SIM_INTERVAL_MS` | No | Demo simulator interval; configuration is capped at 3000 ms. | `3000` |
| `ADMIN_EMAIL` | No | Email used by the admin seed script. | `admin@krikbuzz.live` |
| `ADMIN_PASSWORD` | No | Password used by the admin seed script. Set a strong, unique value locally; never publish it. | `<your-strong-admin-password>` |
| `ADMIN_USERNAME` | No | Username used by the admin seed script. | `match_admin` |

### Client — `client/.env`

| Variable | Required | Description | Example |
| --- | --- | --- | --- |
| `VITE_API_URL` | No | Base URL for HTTP API requests. | `http://localhost:4000` |
| `VITE_SOCKET_URL` | No | Socket.IO server URL. | `http://localhost:4000` |

> [!WARNING]
> Never expose `SUPABASE_SERVICE_ROLE_KEY` or commit real `.env` files. Client-side Vite variables are bundled into browser assets; only put public values in `VITE_*` variables.

## Usage / API Reference

### Useful npm scripts

Run these from the repository root:

| Command | Description |
| --- | --- |
| `npm run dev` | Start the API and Vite client concurrently. |
| `npm run build` | Build the client into `client/dist`. |
| `npm test` | Run the server test suite using Node's test runner. |
| `npm run seed:admin` | Create or update the configured admin account. |

Server-only commands can also be run from the `server` directory:

```bash
npm run dev
npm start
npm test
npm run seed:admin
```

### Deployment

| Resource | URL |
| --- | --- |
| Live client | [Krikbuzz Live dashboard](https://krikbuzz-live-client-mvnu.onrender.com) |
| Live API | [Krikbuzz Live API](https://krikbuzz-live-api-pybq.onrender.com) |
| Health check | [`GET /api/health`](https://krikbuzz-live-api-pybq.onrender.com/api/health) |

The Render Blueprint in `render.yaml` defines a Node web service for the API and a static site for the Vite client. Configure the Supabase and Gemini secrets in Render and apply the database migrations before using the deployment.

### REST API

The API base URL is `http://localhost:4000` locally or the deployed API URL above. JSON request bodies are expected where applicable. Authenticated routes use a bearer token:

```http
Authorization: Bearer <supabase-access-token>
```

| Method | Endpoint | Authentication | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health status. |
| `POST` | `/api/auth/signup` | Public | Create a fan account. |
| `POST` | `/api/auth/login` | Public | Log in with email and password. |
| `GET` | `/api/auth/me` | Bearer token | Get the current user. |
| `GET` | `/api/matches` | Public | List matches. |
| `GET` | `/api/matches/:id` | Public | Get match state, computed scoreboard, and recent balls. |
| `GET` | `/api/matches/:id/balls?since=0` | Public | Get balls with sequence numbers greater than `since`. |
| `GET` | `/api/matches/:id/leaderboard` | Public | Get leaderboard entries. |
| `GET` | `/api/matches/:id/predictions/me` | Bearer token | Get the current user's predictions. |
| `POST` | `/api/matches/:id/predictions` | Bearer token | Lock an over prediction. |
| `GET` | `/api/matches/:id/chat` | Public | Read recent chat messages. |
| `POST` | `/api/matches/:id/chat` | Bearer token | Submit a moderated chat message. |
| `POST` | `/api/matches/:id/ask` | Public | Ask a match-grounded question. |
| `GET` | `/api/matches/:id/summary` | Public | Get an innings summary. |
| `POST` | `/api/admin/simulator/start` | Admin token | Start the simulator. |
| `POST` | `/api/admin/simulator/pause` | Admin token | Pause the simulator. |
| `POST` | `/api/admin/simulator/reset` | Admin token | Reset the demo match. |
| `POST` | `/api/admin/simulator/step` | Admin token | Advance one simulator step. |
| `POST` | `/api/admin/simulator/speed` | Admin token | Update simulator interval. |
| `POST` | `/api/matches/:id/simulate` | Admin token | Alternate admin simulator control endpoint (`step`, `start`, `pause`, `reset`, or `speed`). |

#### Check API health

```bash
curl https://krikbuzz-live-api-pybq.onrender.com/api/health
```

Expected response:

```json
{
  "status": "ok"
}
```

#### Fetch the demo match

```bash
curl https://krikbuzz-live-api-pybq.onrender.com/api/matches/demo
```

The response contains `match`, a computed `scoreboard`, and a `balls` array (up to the latest 60 balls).

#### Fetch ball events after a sequence number

```bash
curl "http://localhost:4000/api/matches/demo/balls?since=0"
```

The response shape is:

```json
{
  "matchId": "demo",
  "since": 0,
  "balls": []
}
```

The array is populated with persisted events whose `seq` is greater than `since`.

#### Lock an over prediction

```bash
curl -X POST "http://localhost:4000/api/matches/demo/predictions" \
  -H "Authorization: Bearer <supabase-access-token>" \
  -H "Content-Type: application/json" \
  -d '{"innings":1,"over":2,"bucket":"6-10"}'
```

The accepted `bucket` values are `0-5`, `6-10`, and `11+`. A user can lock one prediction per over; predictions are accepted only for eligible upcoming overs in the active innings.

#### Send a chat message

```bash
curl -X POST "http://localhost:4000/api/matches/demo/chat" \
  -H "Authorization: Bearer <supabase-access-token>" \
  -H "Content-Type: application/json" \
  -d '{"text":"Come on India!"}'
```

Chat messages are limited to 300 characters and five messages per user per ten seconds, and are subject to moderation.

### Realtime events

The client connects to the Socket.IO server and joins a match room by emitting `match:join` with `matchId` and `last_seq`. Events handled by the client include:

- `match:replay` — missed persisted ball events after reconnect.
- `ball:new` — a new ball and scoreboard update.
- `ball:commentary` — generated ball commentary.
- `match:state` — match state and simulator updates.
- `chat:new` — a new chat message.
- `leaderboard:update` — refreshed leaderboard.
- `predictions:scored` — prediction scoring result.
- `innings:summary` — innings summary payload.

A raw WebSocket endpoint is also exposed at `/ws` by the server's socket hub.

## Project Structure

```text
Krikbuzz-Live/
├── client/
│   ├── public/                 # Static client assets
│   ├── src/
│   │   ├── components/         # Scoreboard, ball feed, chat, predictions, panels
│   │   ├── context/            # Authentication context
│   │   ├── hooks/              # Live match socket hook
│   │   ├── lib/                # HTTP API helper
│   │   ├── utils/              # Voice recognition and wicket notifications
│   │   ├── App.jsx             # Main match-centre UI
│   │   └── main.jsx            # React entry point
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── src/
│   │   ├── db/                 # Supabase clients
│   │   ├── middleware/         # Authentication and role checks
│   │   ├── routes/             # Auth, matches, and admin API routes
│   │   ├── scripts/            # Admin account seeding
│   │   ├── services/           # Gemini integration
│   │   ├── simulator/          # Demo match simulator
│   │   ├── socket/             # Socket.IO and WebSocket hub
│   │   ├── utils/              # Scoreboard, scoring, and rate limiter
│   │   ├── config.js
│   │   └── index.js            # API and realtime server entry point
│   ├── tests/                  # API contract and unit/integration tests
│   ├── .env.example
│   └── package.json
├── supabase/
│   └── migrations/             # Ordered PostgreSQL schema migrations
├── architecture.md             # Architecture overview
├── render.yaml                 # Render Blueprint for API and static client
├── package.json                # Root development/build/test scripts
└── README.md
```

## Contributing & License

### Contributing

1. Fork the repository and create a feature branch:
   ```bash
   git checkout -b feature/your-change
   ```
2. Make a focused change and add or update tests where appropriate.
3. Run the server test suite and client production build:
   ```bash
   npm test
   npm run build
   ```
4. Commit your changes and open a pull request with a clear description, test notes, and any relevant screenshots or API examples.

### License

No license file or license declaration was present in the supplied project files. Add a `LICENSE` file and replace the badge above once the project's license has been selected.
