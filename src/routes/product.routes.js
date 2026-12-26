import express from "express";

import {
  listProducts,
  getProduct,
  addProduct,
  checkProductStock,
} from "../controllers/product.controller.js";

import {
  authenticate,
  authorize,
} from "../middlewares/auth.middleware.js";

const router = express.Router();

// Public Routes
router.get("/", listProducts);
router.get("/:id/stock-check", checkProductStock);
router.get("/:id", getProduct);

// Admin Only
router.post("/", authenticate, authorize("admin"), addProduct);

export default router;