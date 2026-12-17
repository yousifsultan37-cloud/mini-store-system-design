import * as productService from './product.service.js';

const orders = [];
let nextOrderId = 1;

export function getOrderById(id) {
  return orders.find(o => o.id === id) || null;
}

export function createOrder({ items }) {
  // الخطوة 1: التحقق من كل العناصر أولاً قبل خصم أي مخزون (تجنباً للخصم الجزئي)
  const resolvedItems = [];
  let totalPrice = 0;

  for (const item of items) {
    const product = productService.getProductById(item.productId);
    if (!product) {
      return { error: 'PRODUCT_NOT_FOUND', message: `Product ${item.productId} not found` };
    }
    if (product.stock < item.quantity) {
      return {
        error: 'INSUFFICIENT_STOCK',
        message: `Not enough stock for "${product.name}". Available: ${product.stock}`
      };
    }
    resolvedItems.push({
      productId: product.id,
      name: product.name,
      unitPrice: product.price,
      quantity: item.quantity
    });
    totalPrice += product.price * item.quantity;
  }

  // الخطوة 2: خصم المخزون بعد التأكد إن كل العناصر متاحة
  for (const item of resolvedItems) {
    productService.decrementStock(item.productId, item.quantity);
  }

  const newOrder = {
    id: nextOrderId++,
    items: resolvedItems,
    totalPrice,
    status: 'PENDING',
    createdAt: new Date().toISOString()
  };

  orders.push(newOrder);
  return { order: newOrder };
}