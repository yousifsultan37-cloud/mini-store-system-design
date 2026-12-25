import { Router } from "express";
import {
  getOrder,
  placeOrder,
  changeOrderStatus,
} from "../controllers/order.controller.js";

const router = Router();

router.get("/:id", getOrder);
router.post("/", placeOrder);
router.patch("/:id/status", changeOrderStatus);

export default router;
