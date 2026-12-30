import http from "node:http";
import app from "./app.js";
import { initWebSocketServer } from "./realtime/ws.service.js";

const PORT = process.env.PORT || 3000;

const server = http.createServer(app);
initWebSocketServer(server);

server.on("error", (err) => {
  console.error(
    `Failed to start Mini Store server on port ${PORT}:`,
    err.message,
  );
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`Mini Store server running on http://localhost:${PORT}`);
  console.log(`WebSocket server ready on ws://localhost:${PORT}/ws`);
});
