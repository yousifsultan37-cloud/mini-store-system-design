import { buildSchema, GraphQLError } from "graphql";
import * as productService from "../services/product.service.js";
import * as reviewService from "../services/review.service.js";

// 1. تعريف العقد (Schema Definition Language - SDL)
export const schema = buildSchema(`
  type Review {
    id: Int!
    productId: Int!
    userName: String!
    rating: Int!
    comment: String
  }

  type Product {
    id: Int!
    name: String!
    price: Float!
    category: String!
    stock: Int!
    reviews: [Review!]!
  }

  input AddReviewInput {
    productId: Int!
    userName: String!
    rating: Int!
    comment: String
  }

  type Query {
    products(category: String, inStock: Boolean, limit: Int): [Product!]!
    product(id: Int!): Product
  }

  type Mutation {
    addReview(input: AddReviewInput!): Review!
  }
`);

// دالة مساعدة تغلف المنتج بحيث لا يُستعلم عن التقييمات إلا إذا طلبها العميل فعلاً
function attachReviewsResolver(product) {
  return {
    ...product,
    reviews: () => {
      console.log(
        `[GraphQL DB Query] Fetching reviews for product #${product.id}`,
      );
      return reviewService.getReviewsByProductId(product.id);
    },
  };
}

// 2. الـ Resolvers (إعادة استخدام نفس الـ Services بدون تكرار منطق العمل)
export const rootValue = {
  products: ({ category, inStock, limit }) => {
    const result = productService.getAllProducts({
      category,
      inStock: inStock ? "true" : undefined,
      limit,
    });
    return result.items.map(attachReviewsResolver);
  },

  product: ({ id }) => {
    const product = productService.getProductById(id);
    if (!product) {
      throw new GraphQLError(`Product with ID ${id} does not exist`, {
        extensions: { code: "PRODUCT_NOT_FOUND", httpStatus: 404 },
      });
    }
    return attachReviewsResolver(product);
  },

  addReview: ({ input }, context) => {
    // Authentication Check
    if (!context?.user) {
      throw new GraphQLError("Authentication required to add a review", {
        extensions: { code: "UNAUTHENTICATED", httpStatus: 401 },
      });
    }

    const { productId, userName, rating, comment } = input;

    if (!productService.getProductById(productId)) {
      throw new GraphQLError(`Product with ID ${productId} does not exist`, {
        extensions: { code: "PRODUCT_NOT_FOUND", httpStatus: 404 },
      });
    }

    if (!userName?.trim() || rating < 1 || rating > 5) {
      throw new GraphQLError('"userName" and "rating" (1-5) are required', {
        extensions: { code: "VALIDATION_ERROR", httpStatus: 400 },
      });
    }

    return reviewService.createReview({ productId, userName, rating, comment });
  },
};
