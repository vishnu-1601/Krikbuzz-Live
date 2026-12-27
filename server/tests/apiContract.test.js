import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { createMatchesRouter } from '../src/routes/matches.js';
import authRoutes from '../src/routes/auth.js';

function buildTestApp() {
  const app = express();
  app.use(express.json());
  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  const mockHub = {
    emitChatNew: () => {},
    emitBallNew: () => {},
  };
  app.use('/api/auth', authRoutes);
  app.use('/api/matches', createMatchesRouter({ hub: mockHub, simulator: { matchId: 'demo' } }));
  return app;
}

test('API contract: health, matches, balls?since=, and auth guards', async () => {
  const app = buildTestApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. GET /api/health
    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), { status: 'ok' });

    // 2. GET /api/matches (against live Supabase)
    const matchesRes = await fetch(`${base}/api/matches`);
    assert.equal(matchesRes.status, 200);
    const matchesJson = await matchesRes.json();
    assert.ok(Array.isArray(matchesJson.matches));
    assert.ok(matchesJson.matches.some((m) => m.id === 'demo'));

    // 3. GET /api/matches/demo/balls?since=0
    const ballsRes = await fetch(`${base}/api/matches/demo/balls?since=0`);
    assert.equal(ballsRes.status, 200);
    const ballsJson = await ballsRes.json();
    assert.ok(Array.isArray(ballsJson.balls));
    for (let i = 1; i < ballsJson.balls.length; i++) {
      assert.ok(ballsJson.balls[i].seq > ballsJson.balls[i - 1].seq);
    }

    // 4. Unauthenticated guards on protected endpoints
    const simRes = await fetch(`${base}/api/matches/demo/simulate`, { method: 'POST' });
    assert.equal(simRes.status, 401);

    const predRes = await fetch(`${base}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '0-5' }),
    });
    assert.equal(predRes.status, 401);

    const chatRes = await fetch(`${base}/api/matches/demo/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Go India!' }),
    });
    assert.equal(chatRes.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
