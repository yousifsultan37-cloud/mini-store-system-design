import cors from "cors";
import express from "express";
import { createHandler } from "graphql-http/lib/use/express";
import helmet from "helmet";
import { rootValue, schema } from "./graphql/schema.js";
import {
  isValidInternalKey,
  optionalAuthenticate,
} from "./middlewares/auth.middleware.js";
import { createRateLimiter } from "./middlewares/rateLimit.middleware.js";
import authRoutes from "./routes/auth.routes.js";
import orderRoutes from "./routes/order.routes.js";
import productRoutes from "./routes/product.routes.js";

const app = express();
const INSTANCE_PORT = process.env.PORT || 3000;

app.set("trust proxy", 1);
app.use(helmet());

const ALLOWED_ORIGINS = ["http://localhost:5173", "http://localhost:3000"];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || ALLOWED_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

const apiRateLimiter = createRateLimiter({
  name: "api",
  windowMs: 60_000,
  maxRequests: 20,
  skip: (req) => isValidInternalKey(req.headers["x-internal-api-key"]),
});

app.use("/api/", apiRateLimiter);
app.use(express.json({ limit: "100kb" }));

app.use((_req, res, next) => {
  res.setHeader("X-Served-By", `server-${INSTANCE_PORT}`);
  next();
});

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    port: INSTANCE_PORT,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/products", productRoutes);
app.use("/api/v1/orders", orderRoutes);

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

// 404 Catch-all
app.use((req, res) => {
  res.status(404).json({
    status: "error",
    error: {
      code: "ROUTE_NOT_FOUND",
      message: `Cannot ${req.method} ${req.originalUrl}`,
    },
  });
});

// Global Error Handler (بما في ذلك أخطاء JSON غير الصالح)
app.use((err, _req, res, _next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      status: "error",
      error: {
        code: "INVALID_JSON",
        message: "Malformed JSON in request body",
      },
    });
  }

  console.error("[UNHANDLED ERROR]", err);
  res.status(500).json({
    status: "error",
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred",
    },
  });
});

export default app;
