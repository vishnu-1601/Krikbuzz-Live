import test from 'node:test';
import assert from 'node:assert/strict';
import { getBucketForRuns, scorePrediction } from '../src/utils/scoring.js';

test('getBucketForRuns maps run totals to correct buckets (0-5, 6-10, 11+)', () => {
  assert.equal(getBucketForRuns(0), '0-5');
  assert.equal(getBucketForRuns(5), '0-5');
  assert.equal(getBucketForRuns(6), '6-10');
  assert.equal(getBucketForRuns(10), '6-10');
  assert.equal(getBucketForRuns(11), '11+');
  assert.equal(getBucketForRuns(24), '11+');
});

test('scorePrediction awards +10 exact, +3 adjacent, and 0 otherwise', () => {
  assert.deepEqual(scorePrediction('6-10', 8), { actualBucket: '6-10', points: 10 });
  assert.deepEqual(scorePrediction('6-10', 4), { actualBucket: '0-5', points: 3 });
  assert.deepEqual(scorePrediction('6-10', 14), { actualBucket: '11+', points: 3 });
  assert.deepEqual(scorePrediction('0-5', 15), { actualBucket: '11+', points: 0 });
  assert.deepEqual(scorePrediction('11+', 2), { actualBucket: '0-5', points: 0 });
});
