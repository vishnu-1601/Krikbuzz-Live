import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import WebSocket from 'ws';
import { createSocketHub } from '../src/socket/socketHub.js';

function createMockDb(ballsList, delayMs = 0) {
  return {
    from(table) {
      assert.equal(table, 'balls');
      let minSeq = 0;
      return {
        select() { return this; },
        eq() { return this; },
        gt(_col, val) {
          minSeq = val;
          return this;
        },
        order() { return this; },
        async limit() {
          if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
          return {
            data: ballsList.filter((b) => b.seq > minSeq).sort((a, b) => a.seq - b.seq),
            error: null,
          };
        },
      };
    },
  };
}

test('/ws replays missed balls and hands off to live without gaps or duplicates', async () => {
  const initialBalls = [
    { seq: 1, match_id: 'demo', runs_bat: 1 },
    { seq: 2, match_id: 'demo', runs_bat: 4 },
    { seq: 3, match_id: 'demo', runs_bat: 0 },
    { seq: 4, match_id: 'demo', runs_bat: 6 },
    { seq: 5, match_id: 'demo', runs_bat: 2 },
  ];

  const httpServer = http.createServer();
  const hub = createSocketHub(httpServer, '*', createMockDb(initialBalls, 60));

  await new Promise((resolve) => httpServer.listen(0, resolve));
  const { port } = httpServer.address();

  const received = [];
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=2`);

  ws.on('message', (raw) => {
    received.push(JSON.parse(raw.toString()));
  });

  await new Promise((resolve) => ws.on('open', resolve));

  // Emit ball #5 (duplicate of DB replay) and #6 (new live ball) while DB replay is still in-flight (60ms)
  setTimeout(() => {
    hub.emitBallNew('demo', { ball: { seq: 5, match_id: 'demo', runs_bat: 2 }, scoreboard: {} });
    hub.emitBallNew('demo', { ball: { seq: 6, match_id: 'demo', runs_bat: 4 }, scoreboard: {} });
  }, 15);

  await new Promise((resolve) => setTimeout(resolve, 150));

  // Emit ball #7 after handoff is complete
  hub.emitBallNew('demo', { ball: { seq: 7, match_id: 'demo', runs_bat: 1 }, scoreboard: {} });
  await new Promise((resolve) => setTimeout(resolve, 50));

  ws.close();
  hub.io.close();
  await new Promise((resolve) => httpServer.close(resolve));

  assert.deepEqual(
    received.map((m) => ({ type: m.type, seq: m.seq })),
    [
      { type: 'ball', seq: 3 },
      { type: 'ball', seq: 4 },
      { type: 'ball', seq: 5 },
      { type: 'ball', seq: 6 },
      { type: 'ball', seq: 7 },
    ]
  );
});

test('/ws fans out live delivery to 50 concurrent clients under 1s with measured latency', async () => {
  const httpServer = http.createServer();
  const hub = createSocketHub(httpServer, '*', createMockDb([], 0));

  await new Promise((resolve) => httpServer.listen(0, resolve));
  const { port } = httpServer.address();

  const CLIENT_COUNT = 50;
  const clients = [];
  const latencies = [];

  await Promise.all(
    Array.from({ length: CLIENT_COUNT }, () => {
      return new Promise((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=10`);
        ws.once('open', resolve);
        ws.once('error', reject);
        clients.push(ws);
      });
    })
  );

  // Give replay handshake a brief moment to complete
  await new Promise((resolve) => setTimeout(resolve, 50));

  const startTime = performance.now();
  const deliveryPromises = clients.map(
    (ws) =>
      new Promise((resolve) => {
        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString());
          if (msg.type === 'ball' && msg.seq === 11) {
            latencies.push(performance.now() - startTime);
            resolve(msg);
          }
        });
      })
  );

  hub.emitBallNew('demo', {
    ball: { seq: 11, match_id: 'demo', runs_bat: 6, batter: 'V. Kohli', bowler: 'M. Starc' },
    scoreboard: { runs: 100, wickets: 1 },
  });

  const msgs = await Promise.all(deliveryPromises);
  assert.equal(msgs.length, CLIENT_COUNT);

  latencies.sort((a, b) => a - b);
  const avgMs = latencies.reduce((s, v) => s + v, 0) / latencies.length;
  const maxMs = latencies[latencies.length - 1];
  const p95Ms = latencies[Math.floor(latencies.length * 0.95)];

  console.log(
    `[50-client /ws benchmark] min=${latencies[0].toFixed(2)}ms avg=${avgMs.toFixed(2)}ms p95=${p95Ms.toFixed(2)}ms max=${maxMs.toFixed(2)}ms`
  );
  assert.ok(maxMs < 1000, `Expected max latency < 1000ms, got ${maxMs}ms`);

  for (const ws of clients) ws.close();
  hub.io.close();
  await new Promise((resolve) => httpServer.close(resolve));
});
