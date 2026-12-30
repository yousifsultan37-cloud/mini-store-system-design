import { Router } from "express";
import { login, register } from "../controllers/auth.controller.js";
import { createRateLimiter } from "../middlewares/rateLimit.middleware.js";

const router = Router();

const loginRateLimiter = createRateLimiter({
  name: "login",
  windowMs: 60_000,
  maxRequests: 5,
  message: "Too many login attempts. Please wait a minute before trying again.",
});

router.post("/register", register);
router.post("/login", loginRateLimiter, login);

export default router;
