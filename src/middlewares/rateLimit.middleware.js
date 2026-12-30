const STATE_SERVER_URL =
  process.env.STATE_SERVER_URL || "http://localhost:4000";
const INTERNAL_API_KEY =
  process.env.INTERNAL_API_KEY || "dev-only-internal-worker-key-change-in-prod";

export function createRateLimiter({
  name = "default",
  windowMs = 60_000,
  maxRequests = 20,
  message,
  skip,
  failClosed = false,
} = {}) {
  return async (req, res, next) => {
    if (process.env.DISABLE_RATE_LIMIT === "true") {
      return next();
    }
    if (typeof skip === "function" && skip(req)) {
      return next();
    }

    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    const key = `${name}:${clientIp}`;

    try {
      const response = await fetch(`${STATE_SERVER_URL}/ratelimit/check`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-internal-api-key": INTERNAL_API_KEY,
        },
        body: JSON.stringify({ key, windowMs, maxRequests }),
        signal: AbortSignal.timeout(200),
      });

      if (!response.ok) {
        throw new Error(`State server returned HTTP ${response.status}`);
      }

      const result = await response.json();

      res.setHeader("X-RateLimit-Limit", String(result.limit));
      res.setHeader("X-RateLimit-Remaining", String(result.remaining));

      if (!result.allowed) {
        res.setHeader("Retry-After", String(result.retryAfterSeconds));
        return res.status(429).json({
          status: "error",
          error: {
            code: "TOO_MANY_REQUESTS",
            message:
              message ||
              `Rate limit exceeded. Try again in ${result.retryAfterSeconds} seconds.`,
          },
        });
      }

      next();
    } catch (err) {
      if (failClosed) {
        return res.status(503).json({
          status: "error",
          error: {
            code: "RATE_LIMITER_UNAVAILABLE",
            message: "Security rate limiter is temporarily unavailable",
          },
        });
      }
      console.warn(
        `[RATE-LIMIT FAIL-OPEN] (${name}) State server unreachable: ${err.message}`,
      );
      next();
    }
  };
}
