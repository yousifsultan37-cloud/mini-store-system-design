const STATE_SERVER_URL =
  process.env.STATE_SERVER_URL || "http://localhost:4000";
const INTERNAL_API_KEY =
  process.env.INTERNAL_API_KEY || "dev-only-internal-worker-key-change-in-prod";

const HEADERS = {
  "Content-Type": "application/json",
  "x-internal-api-key": INTERNAL_API_KEY,
};

class CentralizedCache {
  async get(key) {
    try {
      const res = await fetch(
        `${STATE_SERVER_URL}/cache/${encodeURIComponent(key)}`,
        {
          headers: HEADERS,
          signal: AbortSignal.timeout(200), // مهلة قصيرة جداً لمنع إبطاء الطلب لو الكاش معلق
        },
      );
      if (!res.ok) return null;
      const data = await res.json();
      return data.hit ? data.value : null;
    } catch {
      // Fail-Open: لو المخزن المركزي وقع، نرجّع null فيقرأ السيرفر من SQLite مباشرة
      console.warn(`[CACHE FAIL-OPEN] State server unreachable for GET ${key}`);
      return null;
    }
  }

  async set(key, value, ttlSeconds = 30) {
    try {
      await fetch(`${STATE_SERVER_URL}/cache/${encodeURIComponent(key)}`, {
        method: "PUT",
        headers: HEADERS,
        body: JSON.stringify({ value, ttlSeconds }),
        signal: AbortSignal.timeout(200),
      });
    } catch {
      console.warn(`[CACHE FAIL-OPEN] State server unreachable for SET ${key}`);
    }
  }

  async del(key) {
    try {
      await fetch(`${STATE_SERVER_URL}/cache/${encodeURIComponent(key)}`, {
        method: "DELETE",
        headers: HEADERS,
        signal: AbortSignal.timeout(200),
      });
    } catch {
      console.warn(`[CACHE FAIL-OPEN] State server unreachable for DEL ${key}`);
    }
  }
}

export const cache = new CentralizedCache();
