/**
 * In-memory sliding window rate limiter.
 * Default: 5 messages per 10,000 ms per key (user_id).
 */
export class SlidingWindowRateLimiter {
  constructor({ maxRequests = 5, windowMs = 10_000 } = {}) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.timestamps = new Map();
  }

  check(key, now = Date.now()) {
    const cutoff = now - this.windowMs;
    const recent = (this.timestamps.get(key) || []).filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0];
      const retryAfterMs = Math.max(1, oldest + this.windowMs - now);
      this.timestamps.set(key, recent);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    recent.push(now);
    this.timestamps.set(key, recent);
    return {
      allowed: true,
      remaining: this.maxRequests - recent.length,
      retryAfterSeconds: 0,
    };
  }
}
