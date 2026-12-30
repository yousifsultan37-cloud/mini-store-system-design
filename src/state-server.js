import crypto from "node:crypto";
import http from "node:http";

const STATE_PORT = process.env.STATE_PORT || 4000;
const INTERNAL_API_KEY =
  process.env.INTERNAL_API_KEY || "dev-only-internal-worker-key-change-in-prod";

const cacheStore = new Map();
const rateLimitStore = new Map();

function isValidInternalKey(providedKey) {
  if (typeof providedKey !== "string" || !providedKey) return false;
  const providedHash = crypto.createHash("sha256").update(providedKey).digest();
  const expectedHash = crypto
    .createHash("sha256")
    .update(INTERNAL_API_KEY)
    .digest();
  return crypto.timingSafeEqual(providedHash, expectedHash);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 100_000) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

// تنظيف دوري للمفاتيح المنتهية لمنع امتلاء الرام (Active Expiration)
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of cacheStore.entries()) {
    if (now > entry.expiresAt) cacheStore.delete(key);
  }
}, 60_000).unref();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${STATE_PORT}`);

  if (req.method === "GET" && url.pathname === "/health") {
    return sendJson(res, 200, {
      status: "ok",
      service: "central-state-server",
    });
  }

  // حماية المخزن المركزي بالمفتاح الداخلي
  if (!isValidInternalKey(req.headers["x-internal-api-key"])) {
    return sendJson(res, 401, { error: "INVALID_INTERNAL_KEY" });
  }

  try {
    // 1. عمليات الـ Cache المركزي: /cache/:key
    if (url.pathname.startsWith("/cache/")) {
      const key = decodeURIComponent(url.pathname.slice("/cache/".length));

      if (req.method === "GET") {
        const entry = cacheStore.get(key);
        if (!entry || Date.now() > entry.expiresAt) {
          cacheStore.delete(key);
          return sendJson(res, 200, { hit: false, value: null });
        }
        return sendJson(res, 200, { hit: true, value: entry.value });
      }

      if (req.method === "PUT") {
        const { value, ttlSeconds = 30 } = await readJsonBody(req);
        cacheStore.set(key, {
          value,
          expiresAt: Date.now() + ttlSeconds * 1000,
        });
        return sendJson(res, 200, { ok: true });
      }

      if (req.method === "DELETE") {
        cacheStore.delete(key);
        return sendJson(res, 200, { ok: true });
      }
    }

    // 2. عملية فحص وتحديث ذرّية (Atomic) للـ Sliding Window Rate Limiter
    if (req.method === "POST" && url.pathname === "/ratelimit/check") {
      const { key, windowMs, maxRequests } = await readJsonBody(req);
      const now = Date.now();
      const windowStart = now - windowMs;

      // تنفيذ متزامن بالكامل بدون أي await -> يمنع الـ Race Condition
      const timestamps = (rateLimitStore.get(key) || []).filter(
        (ts) => ts > windowStart,
      );

      if (timestamps.length >= maxRequests) {
        const oldest = timestamps[0];
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((oldest + windowMs - now) / 1000),
        );
        return sendJson(res, 200, {
          allowed: false,
          limit: maxRequests,
          remaining: 0,
          retryAfterSeconds,
        });
      }

      timestamps.push(now);
      rateLimitStore.set(key, timestamps);

      return sendJson(res, 200, {
        allowed: true,
        limit: maxRequests,
        remaining: maxRequests - timestamps.length,
        retryAfterSeconds: 0,
      });
    }

    sendJson(res, 404, { error: "NOT_FOUND" });
  } catch (err) {
    sendJson(res, 400, { error: err.message });
  }
});

server.on("error", (err) => {
  console.error(
    `Failed to start State Server on port ${STATE_PORT}:`,
    err.message,
  );
  process.exit(1);
});

server.listen(STATE_PORT, () => {
  console.log(
    `Central State Server (Mini Redis) running on http://localhost:${STATE_PORT}`,
  );
});
