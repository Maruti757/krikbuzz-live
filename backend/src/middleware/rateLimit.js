/**
 * Sliding-window in-memory rate limiter per key (e.g., userId + route).
 * For multi-instance scaling (G1), swap the bucket store to Redis sorted sets.
 */
export function createSlidingWindowLimiter({ maxRequests, windowMs, message }) {
  const buckets = new Map();

  // Periodic cleanup to avoid unbounded memory growth
  const cleanup = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, fresh);
      }
    }
  }, Math.max(windowMs, 10000));

  if (typeof cleanup.unref === 'function') {
    cleanup.unref();
  }

  return function rateLimitMiddleware(req, res, next) {
    const userKey = req.user ? String(req.user._id) : req.ip || 'anon';
    const matchKey = req.params.id || 'global';
    const key = `${userKey}:${matchKey}`;
    const now = Date.now();
    const cutoff = now - windowMs;

    const existing = (buckets.get(key) || []).filter((t) => t > cutoff);
    if (existing.length >= maxRequests) {
      const oldest = existing[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      res.set('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: message || `Rate limit exceeded. Max ${maxRequests} requests per ${windowMs / 1000}s.`,
        retryAfterSec,
      });
    }

    existing.push(now);
    buckets.set(key, existing);
    next();
  };
}
