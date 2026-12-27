import { Router } from "express";
import {
  listProducts,
  getProduct,
  addProduct,
  checkProductStock,
} from "../controllers/product.controller.js";
import {
  listProductReviews,
  addProductReview,
} from "../controllers/review.controller.js";
import { authenticate, authorize } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/", listProducts);
router.get("/:id/stock-check", checkProductStock);
router.get("/:id", getProduct);
router.get("/:id/reviews", listProductReviews);
router.post("/:id/reviews", authenticate, addProductReview);
// Nested Resource: Reviews
router.get("/:id/reviews", listProductReviews);
router.post("/:id/reviews", addProductReview);

export default router;
