import db from "../db/database.js";
import { sanitizeText } from "../utils/sanitize.js";

// اترك getReviewsByProductId كما هي بدون أي تعديل

export function createReview({ productId, userName, rating, comment }) {
  // XSS Sanitization
  const safeName = sanitizeText(userName);
  const safeComment = sanitizeText(comment || "");

  const result = db
    .prepare(
      `INSERT INTO reviews (product_id, user_name, rating, comment)
       VALUES (?, ?, ?, ?)`,
    )
    .run(productId, safeName, Number(rating), safeComment);

  return db
    .prepare(
      `SELECT
        id,
        product_id AS productId,
        user_name AS userName,
        rating,
        comment
       FROM reviews
       WHERE id = ?`,
    )
    .get(Number(result.lastInsertRowid));
}
