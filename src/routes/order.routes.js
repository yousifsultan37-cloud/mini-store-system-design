import { Router } from "express";
import {
  changeOrderStatus,
  getOrder,
  placeOrder,
} from "../controllers/order.controller.js";
import {
  authenticate,
  authenticateServiceOrUser,
  authorize,
} from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/:id", authenticateServiceOrUser, getOrder);
router.post("/", authenticate, placeOrder);
router.patch(
  "/:id/status",
  authenticateServiceOrUser,
  authorize("admin", "system"),
  changeOrderStatus,
);

export default router;
