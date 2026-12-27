import test from 'node:test';
import assert from 'node:assert/strict';
import { SlidingWindowRateLimiter } from '../src/utils/rateLimiter.js';

test('SlidingWindowRateLimiter allows 5 requests per 10s and blocks the 6th', () => {
  const limiter = new SlidingWindowRateLimiter({ maxRequests: 5, windowMs: 10_000 });
  const t0 = 1_000_000;

  for (let i = 0; i < 5; i++) {
    const res = limiter.check('user-1', t0 + i * 500);
    assert.equal(res.allowed, true);
  }

  const sixth = limiter.check('user-1', t0 + 3000);
  assert.equal(sixth.allowed, false);
  assert.ok(sixth.retryAfterSeconds >= 1);

  // After 10s window elapses from first request, a new request is allowed
  const afterWindow = limiter.check('user-1', t0 + 10_001);
  assert.equal(afterWindow.allowed, true);
});
