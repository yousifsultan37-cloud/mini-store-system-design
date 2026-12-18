import * as productService from "../services/product.service.js";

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
