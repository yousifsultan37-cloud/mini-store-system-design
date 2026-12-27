export function createRateLimiter({
  windowMs = 60_000,
  maxRequests = 20,
  message,
  skip,
} = {}) {
  // Map<clientIp, number[]> لتخزين أوقات الطلبات
  const requestsLog = new Map();

  return (req, res, next) => {
    // تخطي Rate Limiting للخدمات المستثناة
    if (typeof skip === "function" && skip(req)) {
      return next();
    }

    const key = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const windowStart = now - windowMs;

    // Sliding Window: الاحتفاظ بالطلبات خلال آخر windowMs فقط
    const timestamps = (requestsLog.get(key) || []).filter(
      (ts) => ts > windowStart,
    );

    if (timestamps.length >= maxRequests) {
      const oldestInWindow = timestamps[0];
      const retryAfterSeconds = Math.ceil(
        (oldestInWindow + windowMs - now) / 1000,
      );

      res.setHeader(
        "Retry-After",
        String(Math.max(1, retryAfterSeconds)),
      );
      res.setHeader("X-RateLimit-Limit", String(maxRequests));
      res.setHeader("X-RateLimit-Remaining", "0");

      return res.status(429).json({
        status: "error",
        error: {
          code: "TOO_MANY_REQUESTS",
          message:
            message ||
            `Rate limit exceeded. Try again in ${retryAfterSeconds} seconds.`,
        },
      });
    }

    timestamps.push(now);
    requestsLog.set(key, timestamps);

    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader(
      "X-RateLimit-Remaining",
      String(maxRequests - timestamps.length),
    );

    next();
  };
}