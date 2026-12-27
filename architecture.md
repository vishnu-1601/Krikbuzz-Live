# Architecture

Krikbuzz Live is a React client, an Express and Socket.IO server, and a Supabase-backed data layer. The client uses HTTP for requests and Socket.IO for live match updates.

## System overview

```mermaid
flowchart LR
  Browser[React dashboard] -->|HTTP API| API[Express routes]
  Browser <-->|Socket.IO events| Hub[Socket.IO hub]
  API -->|Auth, profiles, matches, balls, chat, predictions| Supabase[(Supabase)]
  Simulator[Match simulator] -->|Persist match state and events| Supabase
  Simulator -->|Publish live events| Hub
  API -->|Match-grounded questions and summaries| Gemini[Google Gemini]
```

## Main parts

### Client

`client/src` contains the dashboard, UI components, auth context, API helper, and live socket hook. `useMatchSocket` joins the selected match, loads missed events after reconnect, and handles scoreboard, ball, chat, summary, and leaderboard updates.

The Vite app reads these build-time settings:

- `VITE_API_URL` for HTTP requests
- `VITE_SOCKET_URL` for Socket.IO

Both default to `http://localhost:4000` for local development.

### Server

`server/src/index.js` starts the HTTP server, API routes, Socket.IO hub, and demo match simulator.

- `routes/auth.js` handles signup, password login, and the current user.
- `routes/matches.js` serves match data, ball history, chat, predictions, leaderboard, summaries, and match questions.
- `routes/admin.js` exposes simulator controls behind authentication and the admin role check.
- `socket/socketHub.js` broadcasts live updates and replays missed balls when clients reconnect.
- `simulator/MatchSimulator.js` advances the demo match and writes events to Supabase.
- `services/geminiService.js` generates match-grounded answers and summaries.

### Data and access control

Supabase stores profiles, matches, balls, chat messages, and predictions. SQL migrations are in `supabase/migrations` and should be applied in filename order.

The server verifies Supabase access tokens and reads the user's role from `public.profiles`. Signups receive the `fan` role. Admin accounts are created or updated by `server/src/scripts/seedAdmin.js`; admin endpoints check the profile role on the server.

## Deployment

The root `render.yaml` defines two Render services:

1. A Node web service for the API and Socket.IO server.
2. A static site for the Vite build in `client/dist`.

Render connects the client URLs and API CORS origin. Supabase and Gemini credentials are supplied as service environment variables and are not stored in this repository.
