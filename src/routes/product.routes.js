import { Router } from 'express';
import { listProducts, getProduct, addProduct } from '../controllers/product.controller.js';
import { listProductReviews, addProductReview } from '../controllers/review.controller.js';

const router = Router();

router.get('/', listProducts);
router.get('/:id', getProduct);
router.post('/', addProduct);

// Nested Resource: Reviews
router.get('/:id/reviews', listProductReviews);
router.post('/:id/reviews', addProductReview);

export default router;