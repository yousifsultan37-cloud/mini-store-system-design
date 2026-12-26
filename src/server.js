// 1. الـ Imports كلها فوق بس
import http from "node:http";
import express from "express";
import { createHandler } from "graphql-http/lib/use/express";
import productRoutes from "./routes/product.routes.js";
import orderRoutes from "./routes/order.routes.js";
import authRoutes from "./routes/auth.routes.js";
import { schema, rootValue } from "./graphql/schema.js";
import { initWebSocketServer } from "./realtime/ws.service.js";
import cors from "cors";
import helmet from "helmet";
import { createRateLimiter } from "./middlewares/rateLimit.middleware.js";

// 2. إنشاء app والـ Middlewares العامة
const app = express();
const PORT = process.env.PORT || 3000;
// الثقة في أول Proxy (الـ Load Balancer) لقراءة IP العميل الحقيقي من X-Forwarded-For
app.set("trust proxy", 1);

// 1. Security Headers (يضيف CSP و nosniff ويخفي X-Powered-By: Express)
app.use(helmet());

// 2. CORS بـ Whitelist محددة (بدل '*' المفتوحة)
const ALLOWED_ORIGINS = ["http://localhost:5173", "http://localhost:3000"];
app.use(
  cors({
    origin: (origin, callback) => {
      // السماح للطلبات بدون Origin (مثل Thunder Client / curl / Server-to-Server) أو من القائمة المسموحة
      if (!origin || ALLOWED_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      // عدم إرسال هيدر Access-Control-Allow-Origin فيقوم المتصفح بحجب القراءة
      return callback(null, false);
    },
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

// 3. حد عام للـ API (20 طلب/دقيقة لكل IP) وتحديد حجم الـ JSON لمنع إغراق الذاكرة
app.use("/api/", createRateLimiter({ windowMs: 60_000, maxRequests: 20 }));
app.use(express.json({ limit: "100kb" }));

app.use((req, res, next) => {
  res.setHeader("X-Served-By", `server-${PORT}`);
  next();
});

// 3. المسارات (Routes)
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    port: PORT,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/v1/auth", authRoutes); // <-- مكانه الصحيح هنا
app.use("/api/v1/products", productRoutes);
app.use("/api/v1/orders", orderRoutes);

app.all("/graphql", createHandler({ schema, rootValue }));

// 4. بعدهم 404 Catch-all والـ Global Error Handler وتشغيل السيرفر زي ما هما
app.use((req, res) => {
  res.status(404).json({
    status: "error",
    error: {
      code: "ROUTE_NOT_FOUND",
      message: `Cannot ${req.method} ${req.originalUrl}`,
    },
  });
});

// معالجة الأخطاء غير المتوقعة في السيرفر (500 Global Error Handler)
app.use((err, req, res, next) => {
  console.error("Unexpected Server Error:", err);
  res.status(500).json({
    status: "error",
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Something went wrong on the server",
    },
  });
}); // تغليف Express داخل HTTP Server لربط WebSocket على نفس البورت
const server = http.createServer(app);
initWebSocketServer(server);

server.on("error", (err) => {
  console.error(`Failed to start server on port ${PORT}:`, err.message);
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`Mini Store server running on http://localhost:${PORT}`);
  console.log(`WebSocket server ready on ws://localhost:${PORT}/ws`);
});
