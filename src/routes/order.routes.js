import { Router } from 'express';
import { getOrder, placeOrder, changeOrderStatus } from '../controllers/order.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';

const router = Router();

router.get('/:id', authenticate, getOrder);
router.post('/', authenticate, placeOrder);
router.patch('/:id/status', authenticate, authorize('admin'), changeOrderStatus);

export default router;