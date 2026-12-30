import { WebSocket, WebSocketServer } from "ws";

// تخزين المشتركين لكل طلب: Map<orderId, Set<WebSocket>>
const orderSubscriptions = new Map();

export function initWebSocketServer(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", (ws) => {
    console.log("[WS] New client connected");
    ws.subscribedOrders = new Set();

    ws.send(
      JSON.stringify({
        type: "CONNECTED",
        message:
          'Connected to Mini Store WebSocket. Send {"action":"subscribe","orderId":1} to track an order.',
      }),
    );

    ws.on("message", (rawMessage) => {
      try {
        const msg = JSON.parse(rawMessage.toString());

        if (msg.action === "subscribe" && typeof msg.orderId === "number") {
          if (!orderSubscriptions.has(msg.orderId)) {
            orderSubscriptions.set(msg.orderId, new Set());
          }
          orderSubscriptions.get(msg.orderId).add(ws);
          ws.subscribedOrders.add(msg.orderId);

          console.log(`[WS] Client subscribed to order #${msg.orderId}`);
          ws.send(
            JSON.stringify({
              type: "SUBSCRIBED",
              orderId: msg.orderId,
            }),
          );
        } else {
          ws.send(
            JSON.stringify({
              type: "ERROR",
              message: 'Expected {"action":"subscribe","orderId":<number>}',
            }),
          );
        }
      } catch {
        ws.send(
          JSON.stringify({
            type: "ERROR",
            message: "Message must be valid JSON",
          }),
        );
      }
    });

    // تنظيف الذاكرة عند إغلاق الاتصال (منع Memory Leaks)
    ws.on("close", () => {
      for (const orderId of ws.subscribedOrders) {
        const subscribers = orderSubscriptions.get(orderId);
        if (subscribers) {
          subscribers.delete(ws);
          if (subscribers.size === 0) {
            orderSubscriptions.delete(orderId);
          }
        }
      }
      console.log("[WS] Client disconnected and subscriptions cleaned up");
    });
  });

  return wss;
}

export function notifyOrderStatusChange(order) {
  const subscribers = orderSubscriptions.get(order.id);
  if (!subscribers || subscribers.size === 0) return;

  const payload = JSON.stringify({
    type: "ORDER_STATUS_UPDATED",
    data: {
      orderId: order.id,
      status: order.status,
      updatedAt: new Date().toISOString(),
    },
  });

  for (const ws of subscribers) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }

  console.log(
    `[WS] Pushed status "${order.status}" for order #${order.id} to ${subscribers.size} client(s)`,
  );
}
