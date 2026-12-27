import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import authRoutes from './routes/auth.js';
import { createMatchesRouter } from './routes/matches.js';
import { createAdminRouter } from './routes/admin.js';
import { createSocketHub } from './socket/socketHub.js';
import { MatchSimulator } from './simulator/MatchSimulator.js';

const app = express();
const httpServer = http.createServer(app);

app.use(cors({ origin: config.clientOrigin, credentials: true }));
app.use(express.json());

const hub = createSocketHub(httpServer, config.clientOrigin);
const simulator = new MatchSimulator({
  matchId: 'demo',
  intervalMs: config.simIntervalMs,
  hub,
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/matches', createMatchesRouter({ hub, simulator }));
app.use('/api/admin', createAdminRouter({ simulator }));

httpServer.listen(config.port, async () => {
  console.log(`[server] Krikbuzz Live API + Socket.IO listening on http://localhost:${config.port}`);
  try {
    await simulator.start();
    console.log('[simulator] Demo match simulator initialized');
  } catch (err) {
    console.error('[simulator] Failed to start on boot (check Supabase credentials/schema):', err.message);
  }
});
