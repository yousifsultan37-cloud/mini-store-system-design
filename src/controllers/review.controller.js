import * as productService from "../services/product.service.js";
import * as reviewService from "../services/review.service.js";

export function listProductReviews(req, res) {
  const productId = Number(req.params.id);
  if (Number.isNaN(productId) || !productService.getProductById(productId)) {
    return res.status(404).json({
      status: "error",
      error: {
        code: "PRODUCT_NOT_FOUND",
        message: `Product ${req.params.id} not found`,
      },
    });
  }

  const data = reviewService.getReviewsByProductId(productId);
  res.status(200).json({ status: "success", data });
}

export function addProductReview(req, res) {
  const productId = Number(req.params.id);
  if (Number.isNaN(productId) || !productService.getProductById(productId)) {
    return res.status(404).json({
      status: "error",
      error: {
        code: "PRODUCT_NOT_FOUND",
        message: `Product ${req.params.id} not found`,
      },
    });
  }

  const { userName, rating, comment } = req.body;
  if (!userName || typeof rating !== "number" || rating < 1 || rating > 5) {
    return res.status(400).json({
      status: "error",
      error: {
        code: "VALIDATION_ERROR",
        message: '"userName" and numeric "rating" (1-5) are required',
      },
    });
  }

  const created = reviewService.createReview({
    productId,
    userName,
    rating,
    comment,
  });
  res.status(201).json({ status: "success", data: created });
}
