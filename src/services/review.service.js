import db from '../db/database.js';

export function getReviewsByProductId(productId) {
  return db
    .prepare(
      `SELECT id, product_id AS productId, user_name AS userName, rating, comment
       FROM reviews
       WHERE product_id = ?`
    )
    .all(productId);
}

export function createReview({ productId, userName, rating, comment }) {
  const result = db
    .prepare('INSERT INTO reviews (product_id, user_name, rating, comment) VALUES (?, ?, ?, ?)')
    .run(productId, userName.trim(), Number(rating), comment ? comment.trim() : '');

  return db
    .prepare(
      `SELECT id, product_id AS productId, user_name AS userName, rating, comment
       FROM reviews
       WHERE id = ?`
    )
    .get(Number(result.lastInsertRowid));
}