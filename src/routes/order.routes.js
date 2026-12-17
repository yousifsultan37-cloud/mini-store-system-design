import { Router } from 'express';
import { getOrder, placeOrder } from '../controllers/order.controller.js';

const router = Router();

router.get('/:id', getOrder);
router.post('/', placeOrder);

export default router;