import http from "node:http";

const LB_PORT = Number(process.env.LB_PORT || 3000);
const DEFAULT_UPSTREAMS = "localhost:3001,localhost:3002,localhost:3003";

function parseUpstreamServers(raw) {
  const parsed = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const parts = entry.split(":");
      const host = parts[0];
      const port = Number(parts[1]);

      if (
        parts.length !== 2 ||
        !host ||
        !Number.isInteger(port) ||
        port < 1 ||
        port > 65535
      ) {
        throw new Error(
          `Invalid UPSTREAM_SERVERS entry "${entry}". Expected "host:port"`,
        );
      }

      return { host, port, healthy: true };
    });

  if (parsed.length === 0) {
    throw new Error("UPSTREAM_SERVERS must contain at least one host:port");
  }

  return parsed;
}

// قائمة السيرفرات الخلفية (تُقرأ من البيئة لـ Docker أو تبقى localhost محلياً)
const servers = parseUpstreamServers(
  process.env.UPSTREAM_SERVERS || DEFAULT_UPSTREAMS,
);

let currentIndex = 0;

// 1. فحص صحة السيرفرات دورياً (Health Check)
function checkServerHealth(server) {
  const req = http.get(
    {
      host: server.host,
      port: server.port,
      path: "/health",
      timeout: 2000,
    },
    (res) => {
      res.resume();

      const isNowHealthy = res.statusCode === 200;

      if (isNowHealthy !== server.healthy) {
        console.log(
          "[HEALTH] Server %s:%s is now %s",
          server.host,
          server.port,
          isNowHealthy ? "UP" : "DOWN",
        );

        server.healthy = isNowHealthy;
      }
    },
  );

  req.on("error", () => {
    if (server.healthy) {
      console.log(
        "[HEALTH] Server %s:%s is now DOWN",
        server.host,
        server.port,
      );
      server.healthy = false;
    }
  });

  req.on("timeout", () => {
    req.destroy();
  });
}

// تشغيل الفحص كل 5 ثوانٍ وفوراً عند البداية
function runHealthChecks() {
  for (const server of servers) {
    checkServerHealth(server);
  }
}

runHealthChecks();
setInterval(runHealthChecks, 5000);

// 2. اختيار السيرفر التالي (Round Robin بين السيرفرات السليمة فقط)
function getNextHealthyServer() {
  const healthyServers = servers.filter((s) => s.healthy);

  if (healthyServers.length === 0) return null;

  const server = healthyServers[currentIndex % healthyServers.length];

  currentIndex = (currentIndex + 1) % healthyServers.length;

  return server;
}

// 3. استقبال الطلبات وتوجيهها (Reverse Proxy)
const lbServer = http.createServer((clientReq, clientRes) => {
  const target = getNextHealthyServer();

  if (!target) {
    clientRes.writeHead(503, {
      "Content-Type": "application/json",
    });

    return clientRes.end(
      JSON.stringify({
        status: "error",
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: "No healthy backend servers available",
        },
      }),
    );
  }

  console.log(
    "[LB] %s %s -> %s:%s",
    clientReq.method,
    clientReq.url,
    target.host,
    target.port,
  );

  const proxyReq = http.request(
    {
      host: target.host,
      port: target.port,
      path: clientReq.url,
      method: clientReq.method,
      // تمرير IP الحقيقي للعميل
      headers: {
        ...clientReq.headers,
        "x-forwarded-for": clientReq.socket.remoteAddress,
      },
    },
    (proxyRes) => {
      clientRes.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(clientRes);
    },
  );

  proxyReq.on("error", () => {
    target.healthy = false;

    console.log(
      "[LB ERROR] Failed forwarding to %s:%s, marked DOWN",
      target.host,
      target.port,
    );

    if (!clientRes.headersSent) {
      clientRes.writeHead(502, {
        "Content-Type": "application/json",
      });

      clientRes.end(
        JSON.stringify({
          status: "error",
          error: {
            code: "BAD_GATEWAY",
            message: "Backend server failed to respond",
          },
        }),
      );
    }
  });

  clientReq.pipe(proxyReq);
});

lbServer.on("error", (err) => {
  console.error(
    "Failed to start Load Balancer on port %s: %s",
    LB_PORT,
    err.message,
  );
  process.exit(1);
});

lbServer.listen(LB_PORT, () => {
  console.log("Load Balancer running on http://localhost:%s", LB_PORT);
  console.log(
    "Upstreams: %s",
    servers.map((s) => `${s.host}:${s.port}`).join(", "),
  );
});
