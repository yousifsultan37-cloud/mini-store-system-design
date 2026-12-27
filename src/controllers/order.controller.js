
import * as orderService from "../services/order.service.js";

export function getOrder(req, res) {
  const id = Number(req.params.id);

  if (Number.isNaN(id)) {
    return res.status(400).json({
      status: "error",
      error: {
        code: "INVALID_ID",
        message: "Order ID must be a valid number",
      },
    });
  }

  const order = orderService.getOrderById(id);

  if (!order) {
    return res.status(404).json({
      status: "error",
      error: {
        code: "ORDER_NOT_FOUND",
        message: `Order with ID ${id} does not exist`,
      },
    });
  }

  // Resource Ownership / ABAC
  // لا يُسمح برؤية الطلب إلا لصاحبه أو للأدمن أو النظام
  if (
    req.user.role !== "admin" &&
    req.user.role !== "system" &&
    order.userId !== req.user.id
  ) {
    return res.status(403).json({
      status: "error",
      error: {
        code: "FORBIDDEN",
        message: "You are not allowed to view this order",
      },
    });
  }

  res.status(200).json({
    status: "success",
    data: order,
  });
}

export async function placeOrder(req, res) {
  const { items } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      status: "error",
      error: {
        code: "VALIDATION_ERROR",
        message: '"items" must be a non-empty array',
      },
    });
  }

  for (const item of items) {
    if (
      typeof item.productId !== "number" ||
      typeof item.quantity !== "number" ||
      item.quantity <= 0
    ) {
      return res.status(400).json({
        status: "error",
        error: {
          code: "VALIDATION_ERROR",
          message:
            'Each item requires numeric "productId" and positive "quantity"',
        },
      });
    }
  }

  // Create order and associate it with the authenticated user
  const result = await orderService.createOrder({
    items,
    userId: req.user.id,
  });

  if (result.error === "PRODUCT_NOT_FOUND") {
    return res.status(404).json({
      status: "error",
      error: {
        code: result.error,
        message: result.message,
      },
    });
  }

  if (result.error === "INSUFFICIENT_STOCK") {
    return res.status(409).json({
      status: "error",
      error: {
        code: result.error,
        message: result.message,
      },
    });
  }

  res.status(201).json({
    status: "success",
    data: result.order,
  });
}

export function changeOrderStatus(req, res) {
  const id = Number(req.params.id);

  if (Number.isNaN(id)) {
    return res.status(400).json({
      status: "error",
      error: {
        code: "INVALID_ID",
        message: "Order ID must be a valid number",
      },
    });
  }

  const { status } = req.body;

  const result = orderService.updateOrderStatus(id, status);

  if (result.error === "INVALID_STATUS") {
    return res.status(400).json({
      status: "error",
      error: {
        code: result.error,
        message: result.message,
      },
    });
  }

  if (result.error === "ORDER_NOT_FOUND") {
    return res.status(404).json({
      status: "error",
      error: {
        code: result.error,
        message: result.message,
      },
    });
  }

  res.status(200).json({
    status: "success",
    data: result.order,
  });
}
