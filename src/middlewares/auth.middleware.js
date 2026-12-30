import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../services/auth.service.js";

// في الإنتاج يُقرأ من متغير بيئة سري ويُدور دورياً ولا يُمرر أبداً للمتصفح
export const INTERNAL_API_KEY =
  process.env.INTERNAL_API_KEY || "dev-only-internal-worker-key-change-in-prod";

export function isValidInternalKey(providedKey) {
  if (typeof providedKey !== "string" || !providedKey) return false;
  // SHA-256 يوحّد طول الـ Buffers (32 bytes) ويمنع تسريب طول المفتاح أثناء timingSafeEqual
  const providedHash = crypto.createHash("sha256").update(providedKey).digest();
  const expectedHash = crypto
    .createHash("sha256")
    .update(INTERNAL_API_KEY)
    .digest();
  return crypto.timingSafeEqual(providedHash, expectedHash);
}

// 1. Authentication للبشر فقط (JWT -> 401 عند الفشل)
export function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({
      status: "error",
      error: {
        code: "UNAUTHORIZED",
        message:
          "Authentication required. Provide a Bearer token in Authorization header",
      },
    });
  }

  const token = authHeader.slice(7);

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = { id: decoded.id, role: decoded.role };
    next();
  } catch {
    return res.status(401).json({
      status: "error",
      error: {
        code: "INVALID_TOKEN",
        message: "Token is invalid or expired",
      },
    });
  }
}

// 2. Authentication للمسارات التي تحتاجها الخدمات الداخلية مثل الـ Worker (مبدأ أقل صلاحية)
export function authenticateServiceOrUser(req, res, next) {
  const internalKey = req.headers["x-internal-api-key"];

  if (internalKey !== undefined) {
    if (!isValidInternalKey(internalKey)) {
      return res.status(401).json({
        status: "error",
        error: {
          code: "INVALID_INTERNAL_KEY",
          message: "Invalid internal service key",
        },
      });
    }
    req.user = { id: 0, role: "system" };
    return next();
  }

  return authenticate(req, res, next);
}

// 3. مصادقة اختيارية لـ GraphQL (تقرأ التوكن إن وُجد دون حجب الاستعلامات العامة)
export function optionalAuthenticate(req, _res, next) {
  const authHeader = req.headers.authorization;
  req.user = null;

  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      req.user = { id: decoded.id, role: decoded.role };
    } catch {
      req.user = null;
    }
  }

  next();
}

// 4. Authorization (RBAC -> 403 عند الفشل)
export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        status: "error",
        error: {
          code: "FORBIDDEN",
          message: `Access denied. Required role: ${allowedRoles.join(" or ")}`,
        },
      });
    }
    next();
  };
}
