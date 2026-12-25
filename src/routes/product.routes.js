import {
  listProducts,
  getProduct,
  addProduct,
  checkProductStock,
} from "../controllers/product.controller.js";

// باقي الـ imports الموجودة عندك تظل كما هي

import express from "express";

const router = express.Router();

router.get("/", listProducts);
router.get("/:id", getProduct);
router.post("/", addProduct);

// Check product stock via gRPC
router.get("/:id/stock-check", checkProductStock);

export default router;