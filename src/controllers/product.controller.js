import * as productService from "../services/product.service.js";
import grpc from "@grpc/grpc-js";
import { checkStockViaGrpc } from "../grpc/inventory.client.js";
export function listProducts(req, res) {
  const { category, inStock, sort, page, limit } = req.query;
  const result = productService.getAllProducts({
    category,
    inStock,
    sort,
    page,
    limit,
  });

  res.status(200).json({
    status: "success",
    meta: result.meta,
    data: result.items,
  });
}
export function getProduct(req, res) {
  const id = Number(req.params.id);

  if (Number.isNaN(id)) {
    return res.status(400).json({
      status: "error",
      error: {
        code: "INVALID_ID",
        message: "Product ID must be a valid number",
      },
    });
  }

  const { product, cacheStatus } = productService.getProductByIdCached(id);

  if (!product) {
    return res.status(404).json({
      status: "error",
      error: {
        code: "PRODUCT_NOT_FOUND",
        message: `Product with ID ${id} does not exist`,
      },
    });
  }

  res.setHeader("X-Cache", cacheStatus);
  res.status(200).json({
    status: "success",
    data: product,
  });
}
export function addProduct(req, res) {
  const { name, price, category, stock } = req.body;

  // التحقق المبدئي من المدخلات (Input Validation)
  if (!name || typeof price !== "number" || price <= 0 || !category) {
    return res.status(400).json({
      status: "error",
      error: {
        code: "VALIDATION_ERROR",
        message:
          'Fields "name", "category", and a positive numeric "price" are required',
      },
    });
  }

  const created = productService.createProduct({
    name,
    price,
    category,
    stock,
  });

  res.status(201).json({
    status: "success",
    data: created,
  });
}
export async function checkProductStock(req, res) {
  const productId = Number(req.params.id);
  const quantity = Number(req.query.quantity || 1);

  if (Number.isNaN(productId) || Number.isNaN(quantity) || quantity <= 0) {
    return res.status(400).json({
      status: "error",
      error: {
        code: "VALIDATION_ERROR",
        message: "Valid numeric product ID and positive quantity are required",
      },
    });
  }

  try {
    const result = await checkStockViaGrpc(productId, quantity);
    res.status(200).json({
      status: "success",
      protocol: "gRPC (HTTP/2 + Protobuf)",
      data: result,
    });
  } catch (err) {
    if (err.code === grpc.status.NOT_FOUND) {
      return res.status(404).json({
        status: "error",
        error: { code: "PRODUCT_NOT_FOUND", message: err.details },
      });
    }
    if (
      err.code === grpc.status.UNAVAILABLE ||
      err.code === grpc.status.DEADLINE_EXCEEDED
    ) {
      return res.status(503).json({
        status: "error",
        error: {
          code: "INVENTORY_SERVICE_UNAVAILABLE",
          message: "Internal Inventory gRPC microservice is unreachable",
        },
      });
    }
    res.status(500).json({
      status: "error",
      error: { code: "GRPC_ERROR", message: err.details || err.message },
    });
  }
}
