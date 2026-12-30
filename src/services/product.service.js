import { cache } from "../cache/cache.service.js";
import db from "../db/database.js";

export function getAllProducts({
  category,
  inStock,
  sort,
  page = 1,
  limit = 10,
}) {
  const conditions = [];
  const params = [];

  // 1. Filtering باستخدام Parameterized Queries
  if (category) {
    conditions.push("LOWER(category) = LOWER(?)");
    params.push(category);
  }

  if (inStock === "true") {
    conditions.push("stock > 0");
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  // 2. Sorting باستخدام Whitelist
  let orderClause = "ORDER BY id ASC";

  if (sort) {
    const isDesc = sort.startsWith("-");
    const field = isDesc ? sort.slice(1) : sort;

    if (field === "price" || field === "stock") {
      orderClause = `ORDER BY ${field} ${isDesc ? "DESC" : "ASC"}`;
    }
  }

  // 3. Pagination
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.max(1, Math.min(50, Number(limit) || 10));
  const offset = (pageNum - 1) * limitNum;

  const { total } = db
    .prepare(`SELECT COUNT(*) AS total FROM products ${whereClause}`)
    .get(...params);

  const items = db
    .prepare(
      `SELECT * FROM products ${whereClause} ${orderClause} LIMIT ? OFFSET ?`,
    )
    .all(...params, limitNum, offset);

  return {
    items,
    meta: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    },
  };
}

export function getProductById(id) {
  return db.prepare("SELECT * FROM products WHERE id = ?").get(id) || null;
}

export function createProduct({ name, price, category, stock = 0 }) {
  const result = db
    .prepare(
      "INSERT INTO products (name, price, category, stock) VALUES (?, ?, ?, ?)",
    )
    .run(
      name.trim(),
      Number(price),
      category.trim().toLowerCase(),
      Number(stock),
    );

  return getProductById(Number(result.lastInsertRowid));
}

// 4. Cached Product Lookup
export async function getProductByIdCached(id) {
  const cacheKey = `product:${id}`;
  const cachedProduct = await cache.get(cacheKey);

  if (cachedProduct) {
    console.log(`[CACHE HIT] ${cacheKey}`);
    return { product: cachedProduct, cacheStatus: "HIT" };
  }

  console.log(`[CACHE MISS] Querying SQLite for ${cacheKey}`);
  const product = getProductById(id);

  if (product) {
    await cache.set(cacheKey, product, 30);
  }

  return { product, cacheStatus: "MISS" };
}

// 5. Cache Invalidation
export async function invalidateProductCache(id) {
  const cacheKey = `product:${id}`;
  await cache.del(cacheKey);
  console.log(`[CACHE INVALIDATED] ${cacheKey}`);
}

// 6. Atomic Stock Update
export function decrementStock(id, quantity) {
  const result = db
    .prepare(
      "UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?",
    )
    .run(quantity, id, quantity);

  if (result.changes === 0) {
    const product = getProductById(id);

    if (!product) {
      return { error: "NOT_FOUND" };
    }

    return {
      error: "INSUFFICIENT_STOCK",
      available: product.stock,
    };
  }

  return { product: getProductById(id) };
}
