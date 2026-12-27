# Krikbuzz Live

Krikbuzz Live is a real-time cricket match dashboard with a live scoreboard, ball-by-ball commentary, match statistics, fan chat, predictions, a leaderboard, and match questions.

## Stack

- **Client:** React, Vite, Tailwind CSS, and Socket.IO client
- **Server:** Node.js, Express, Socket.IO, and Supabase
- **AI answers:** Google Gemini

## Local setup

Requires Node.js and npm. In PowerShell, use `npm.cmd` for npm commands.

Install dependencies:

```powershell
npm.cmd ci
npm.cmd ci --prefix server
npm.cmd ci --prefix client
```

Create the server environment file from the template and add your Supabase and Gemini credentials:

```powershell
Copy-Item server/.env.example server/.env
```

The client defaults to the local API at `http://localhost:4000`. To change that, copy `client/.env.example` to `client/.env` and set `VITE_API_URL` and `VITE_SOCKET_URL`.

Apply the SQL files in `supabase/migrations` to your Supabase project, in filename order. Then start the client and server:

```powershell
npm.cmd run dev
```

The client runs at `http://localhost:5173`; the API and Socket.IO server run at `http://localhost:4000`. Check the API with `http://localhost:4000/api/health`.

To create an admin, set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_USERNAME` in `server/.env`, then run:

```powershell
npm.cmd run seed:admin
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm.cmd run dev` | Start the client and server for local development |
| `npm.cmd run build` | Build the client |
| `npm.cmd test` | Run the server test suite |
| `npm.cmd run seed:admin` | Create or update the configured admin account |

## Deploy on Render

The root `render.yaml` defines a static client and a Node web service for the API and Socket.IO connection. Create a Render Blueprint from this repository and use the included configuration.

Provide these private values when Render prompts for them:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GEMINI_API_KEY`

Render wires the client and API URLs automatically. Apply the Supabase migrations to the project before using the deployed app. Keep credentials in environment variables; do not commit `.env` files.
