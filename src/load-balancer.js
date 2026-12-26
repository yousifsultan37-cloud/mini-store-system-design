import http from "node:http";

const LB_PORT = 3000;

// قائمة السيرفرات الخلفية
const servers = [
  { host: "localhost", port: 3001, healthy: true },
  { host: "localhost", port: 3002, healthy: true },
  { host: "localhost", port: 3003, healthy: true },
];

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
          `[HEALTH] Server :${server.port} is now ${
            isNowHealthy ? "UP" : "DOWN"
          }`,
        );

        server.healthy = isNowHealthy;
      }
    },
  );

  req.on("error", () => {
    if (server.healthy) {
      console.log(`[HEALTH] Server :${server.port} is now DOWN`);
      server.healthy = false;
    }
  });

  req.on("timeout", () => {
    req.destroy();
  });
}

// تشغيل الفحص كل 5 ثوانٍ وفوراً عند البداية
function runHealthChecks() {
  servers.forEach(checkServerHealth);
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

  console.log(`[LB] ${clientReq.method} ${clientReq.url} -> :${target.port}`);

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

    console.log(`[LB ERROR] Failed forwarding to :${target.port}, marked DOWN`);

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

lbServer.listen(LB_PORT, () => {
  console.log(`Load Balancer running on http://localhost:${LB_PORT}`);
});
