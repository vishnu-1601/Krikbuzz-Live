import test from 'node:test';
import assert from 'node:assert/strict';
import { computeScoreboard } from '../src/utils/scoreboard.js';

test('computeScoreboard accurately tracks runs, wickets, legal overs, and run rate', () => {
  const match = {
    id: 'demo',
    title: 'IND vs AUS',
    team_batting: 'IND',
    team_bowling: 'AUS',
    inning: 1,
    total_overs: 20,
    cycle_start_seq: 10,
    current_seq: 17,
    status: 'live',
    sim_running: true,
  };

  const balls = [
    // Old cycle ball should be ignored
    { seq: 5, inning: 1, is_legal: true, runs_bat: 6, extras: 0, is_wicket: false, batter: 'Old', bowler: 'Old' },
    // Current cycle balls (7 deliveries: 6 legal + 1 wide)
    { seq: 10, inning: 1, is_legal: true, runs_bat: 4, extras: 0, is_wicket: false, batter: 'R. Sharma', bowler: 'M. Starc' },
    { seq: 11, inning: 1, is_legal: false, runs_bat: 0, extras: 1, extra_type: 'wide', is_wicket: false, batter: 'R. Sharma', bowler: 'M. Starc' },
    { seq: 12, inning: 1, is_legal: true, runs_bat: 6, extras: 0, is_wicket: false, batter: 'R. Sharma', bowler: 'M. Starc' },
    { seq: 13, inning: 1, is_legal: true, runs_bat: 0, extras: 0, is_wicket: true, wicket_type: 'bowled', batter: 'R. Sharma', bowler: 'M. Starc' },
    { seq: 14, inning: 1, is_legal: true, runs_bat: 1, extras: 0, is_wicket: false, batter: 'Y. Jaiswal', bowler: 'M. Starc' },
    { seq: 15, inning: 1, is_legal: true, runs_bat: 2, extras: 0, is_wicket: false, batter: 'Y. Jaiswal', bowler: 'M. Starc' },
    { seq: 16, inning: 1, is_legal: true, runs_bat: 0, extras: 0, is_wicket: false, batter: 'Y. Jaiswal', bowler: 'M. Starc' },
    { seq: 17, inning: 1, is_legal: true, runs_bat: 4, extras: 0, is_wicket: false, batter: 'Y. Jaiswal', bowler: 'P. Cummins' },
  ];

  const board = computeScoreboard(balls, match);
  assert.equal(board.runs, 18); // 4 + 1 + 6 + 0 + 1 + 2 + 0 + 4
  assert.equal(board.wickets, 1);
  assert.equal(board.legalBalls, 7);
  assert.equal(board.overs, '1.1');
  assert.equal(board.runRate, ((18 / 7) * 6).toFixed(2));
  assert.equal(board.currentOver, 1);
  assert.equal(board.upcomingOver, 2);
});
