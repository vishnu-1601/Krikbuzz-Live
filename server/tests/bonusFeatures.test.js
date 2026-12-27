import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { buildFallbackInningsSummary, generateInningsSummary } from '../src/services/geminiService.js';
import { createMatchesRouter } from '../src/routes/matches.js';
import {
  shouldNotifyWicket,
  buildWicketNotificationPayload,
} from '../../client/src/utils/wicketNotifications.js';

test('AI Innings Summary: uses stored match data and handles empty innings', async () => {
  const emptySnapshot = {
    scoreboard: {
      teamBatting: 'IND',
      teamBowling: 'AUS',
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      overs: '0.0',
      runRate: '0.00',
      batters: [],
      bowlers: [],
    },
    totalDeliveries: 0,
    boundariesCount: 0,
    wicketsSummary: [],
  };

  const emptyResult = await generateInningsSummary(emptySnapshot);
  assert.equal(emptyResult.grounded, true);
  assert.match(emptyResult.summary, /No deliveries/i);
  assert.deepEqual(emptyResult.highlights, []);

  const liveSnapshot = {
    scoreboard: {
      teamBatting: 'IND',
      teamBowling: 'AUS',
      runs: 84,
      wickets: 2,
      legalBalls: 48,
      overs: '8.0',
      runRate: '10.50',
      batters: [
        { name: 'V. Kohli', runs: 42, balls: 24, fours: 4, sixes: 2 },
        { name: 'R. Sharma', runs: 28, balls: 16, fours: 3, sixes: 1 },
      ],
      bowlers: [
        { name: 'M. Starc', wickets: 2, runsConceded: 24, legalBalls: 18, overs: '3.0' },
      ],
    },
    totalDeliveries: 49,
    boundariesCount: 10,
    wicketsSummary: [
      { over: '5.2', batter: 'R. Sharma', bowler: 'M. Starc', wicketType: 'caught' },
    ],
  };

  const fallback = buildFallbackInningsSummary(liveSnapshot);
  assert.equal(fallback.grounded, true);
  assert.match(fallback.summary, /IND posted 84\/2 in 8\.0 overs/);
  assert.ok(fallback.highlights.some((h) => h.includes('V. Kohli')));
  assert.ok(fallback.highlights.some((h) => h.includes('M. Starc')));
});

test('Wicket Push Notifications: filters non-wickets, duplicates, replays, and denied permission', () => {
  const notifiedSeqs = new Set();
  const wicketBall = {
    match_id: 'demo',
    seq: 42,
    over_num: 6,
    ball_in_over: 4,
    batter: 'V. Kohli',
    bowler: 'M. Starc',
    is_wicket: true,
    wicket_type: 'caught',
  };
  const normalBall = { ...wicketBall, seq: 43, is_wicket: false, wicket_type: null };

  // Normal delivery -> false
  assert.equal(
    shouldNotifyWicket({
      ball: normalBall,
      alertsEnabled: true,
      permission: 'granted',
      notifiedSeqs,
      isReplay: false,
    }),
    false
  );

  // Replayed wicket -> false
  assert.equal(
    shouldNotifyWicket({
      ball: wicketBall,
      alertsEnabled: true,
      permission: 'granted',
      notifiedSeqs,
      isReplay: true,
    }),
    false
  );

  // Permission denied -> false
  assert.equal(
    shouldNotifyWicket({
      ball: wicketBall,
      alertsEnabled: true,
      permission: 'denied',
      notifiedSeqs,
      isReplay: false,
    }),
    false
  );

  // Real live wicket with granted permission -> true, then duplicate -> false
  assert.equal(
    shouldNotifyWicket({
      ball: wicketBall,
      alertsEnabled: true,
      permission: 'granted',
      notifiedSeqs,
      isReplay: false,
    }),
    true
  );
  notifiedSeqs.add(wicketBall.seq);
  assert.equal(
    shouldNotifyWicket({
      ball: wicketBall,
      alertsEnabled: true,
      permission: 'granted',
      notifiedSeqs,
      isReplay: false,
    }),
    false
  );

  const payload = buildWicketNotificationPayload(wicketBall, {
    teamBatting: 'IND',
    runs: 55,
    wickets: 2,
    overs: '6.4',
  });
  assert.match(payload.title, /WICKET! V\. Kohli OUT \(caught\)/);
  assert.match(payload.body, /M\. Starc strikes at 6\.4/);
});

test('Live API: GET /api/matches/demo/summary and POST /api/matches/demo/ask', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/matches', createMatchesRouter({ hub: { emitChatNew: () => {} }, simulator: null }));
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const summaryRes = await fetch(`${base}/api/matches/demo/summary`);
    assert.equal(summaryRes.status, 200);
    const summaryJson = await summaryRes.json();
    assert.equal(summaryJson.matchId, 'demo');
    assert.equal(summaryJson.grounded, true);
    assert.equal(typeof summaryJson.summary, 'string');
    assert.ok(Array.isArray(summaryJson.highlights));

    const askRes = await fetch(`${base}/api/matches/demo/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'What is the current score?' }),
    });
    assert.equal(askRes.status, 200);
    const askJson = await askRes.json();
    assert.equal(typeof askJson.answer, 'string');
    assert.equal(askJson.grounded, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
