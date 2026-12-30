import db from "../db/database.js";
import { enqueueJob } from "../queue/queue.service.js";
import { notifyOrderStatusChange } from "../realtime/ws.service.js";
import * as productService from "./product.service.js";

const VALID_STATUSES = [
  "PENDING",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
];

export function getOrderById(id) {
  const order = db
    .prepare(
      `SELECT
        id,
        user_id AS userId,
        total_price AS totalPrice,
        status,
        created_at AS createdAt
       FROM orders
       WHERE id = ?`,
    )
    .get(id);

  if (!order) return null;

  const items = db
    .prepare(
      `SELECT
        product_id AS productId,
        product_name AS name,
        unit_price AS unitPrice,
        quantity
       FROM order_items
       WHERE order_id = ?`,
    )
    .all(id);

  return { ...order, items };
}

export async function createOrder({ items, userId }) {
  let orderId;
  const resolvedItems = [];

  db.exec("BEGIN");

  try {
    let totalPrice = 0;

    for (const item of items) {
      const product = productService.getProductById(item.productId);

      if (!product) {
        db.exec("ROLLBACK");

        return {
          error: "PRODUCT_NOT_FOUND",
          message: `Product ${item.productId} not found`,
        };
      }

      const stockResult = productService.decrementStock(
        item.productId,
        item.quantity,
      );

      if (stockResult.error === "INSUFFICIENT_STOCK") {
        db.exec("ROLLBACK");

        return {
          error: "INSUFFICIENT_STOCK",
          message: `Not enough stock for "${product.name}". Available: ${stockResult.available}`,
        };
      }

      resolvedItems.push({
        productId: product.id,
        name: product.name,
        unitPrice: product.price,
        quantity: item.quantity,
      });

      totalPrice += product.price * item.quantity;
    }

    const createdAt = new Date().toISOString();

    // Create order with userId
    const orderResult = db
      .prepare(
        `INSERT INTO orders (user_id, total_price, status, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(userId, totalPrice, "PENDING", createdAt);

    orderId = Number(orderResult.lastInsertRowid);

    // Insert order items
    const insertItem = db.prepare(
      `INSERT INTO order_items (
        order_id,
        product_id,
        product_name,
        unit_price,
        quantity
      )
      VALUES (?, ?, ?, ?, ?)`,
    );

    for (const item of resolvedItems) {
      insertItem.run(
        orderId,
        item.productId,
        item.name,
        item.unitPrice,
        item.quantity,
      );
    }

    // Transactional Outbox
    // Save the job in the same transaction as the order.
    enqueueJob("FULFILL_ORDER", { orderId });

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  // Invalidate centralized cache only after successful COMMIT
  for (const item of resolvedItems) {
    await productService.invalidateProductCache(item.productId);
  }

  return { order: getOrderById(orderId) };
}

export function updateOrderStatus(id, status) {
  const normalizedStatus =
    typeof status === "string" ? status.trim().toUpperCase() : "";

  if (!VALID_STATUSES.includes(normalizedStatus)) {
    return {
      error: "INVALID_STATUS",
      message: `Status must be one of: ${VALID_STATUSES.join(", ")}`,
    };
  }

  const result = db
    .prepare("UPDATE orders SET status = ? WHERE id = ?")
    .run(normalizedStatus, id);

  if (result.changes === 0) {
    return {
      error: "ORDER_NOT_FOUND",
      message: `Order with ID ${id} does not exist`,
    };
  }

  const updatedOrder = getOrderById(id);

  // Push real-time update through WebSocket
  notifyOrderStatusChange(updatedOrder);

  return { order: updatedOrder };
}
