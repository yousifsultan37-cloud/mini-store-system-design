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
import {
  isValidInternalKey,
  optionalAuthenticate,
} from "./middlewares/auth.middleware.js";

// 2. إنشاء app والـ Middlewares العامة
const app = express();
const PORT = process.env.PORT || 3000;

// الثقة في أول Proxy (الـ Load Balancer) لقراءة IP العميل الحقيقي من X-Forwarded-For
app.set("trust proxy", 1);

// 1. Security Headers
app.use(helmet());

// 2. CORS بـ Whitelist محددة
const ALLOWED_ORIGINS = ["http://localhost:5173", "http://localhost:3000"];

app.use(
  cors({
    origin: (origin, callback) => {
      // السماح للطلبات بدون Origin أو من القائمة المسموحة
      if (!origin || ALLOWED_ORIGINS.includes(origin)) {
        return callback(null, true);
      }

      return callback(null, false);
    },
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

// 3. Rate Limiter عام للـ API و GraphQL
const apiRateLimiter = createRateLimiter({
  name: "api",
  windowMs: 60_000,
  maxRequests: 20,
  skip: (req) => isValidInternalKey(req.headers["x-internal-api-key"]),
});

app.use("/api/", apiRateLimiter);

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

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/products", productRoutes);
app.use("/api/v1/orders", orderRoutes);

// GraphQL Endpoint (محمي بـ Rate Limiting + تمرير المستخدم عبر Context)
app.all(
  "/graphql",
  apiRateLimiter,
  optionalAuthenticate,
  createHandler({
    schema,
    rootValue,
    context: (req) => ({ user: req.raw?.user || null }),
  }),
);

// 4. 404 Catch-all
app.use((req, res) => {
  res.status(404).json({
    status: "error",
    error: {
      code: "ROUTE_NOT_FOUND",
      message: `Cannot ${req.method} ${req.originalUrl}`,
    },
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error("Unexpected Server Error:", err);

  res.status(500).json({
    status: "error",
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Something went wrong on the server",
    },
  });
});

// HTTP Server + WebSocket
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
