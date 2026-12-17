const reviews = [
  { id: 1, productId: 1, userName: 'Ahmed', rating: 5, comment: 'Great tactile keys' },
  { id: 2, productId: 1, userName: 'Sara', rating: 4, comment: 'A bit loud, but solid build' }
];

let nextReviewId = 3;

export function getReviewsByProductId(productId) {
  return reviews.filter(r => r.productId === productId);
}

export function createReview({ productId, userName, rating, comment }) {
  const newReview = {
    id: nextReviewId++,
    productId,
    userName: userName.trim(),
    rating: Number(rating),
    comment: comment ? comment.trim() : ''
  };
  reviews.push(newReview);
  return newReview;
}