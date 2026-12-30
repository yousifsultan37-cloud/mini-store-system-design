import { Router } from "express";
import {
  addProduct,
  checkProductStock,
  getProduct,
  listProducts,
} from "../controllers/product.controller.js";
import {
  addProductReview,
  listProductReviews,
} from "../controllers/review.controller.js";
import { authenticate, authorize } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/", listProducts);
router.get("/:id/stock-check", checkProductStock);
router.get("/:id", getProduct);
router.post("/", authenticate, authorize("admin"), addProduct);

router.get("/:id/reviews", listProductReviews);
router.post("/:id/reviews", authenticate, addProductReview);

export default router;
