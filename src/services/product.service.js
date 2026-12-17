// بيانات مبدئية في الذاكرة (ستُستبدل بقاعدة بيانات في المرحلة 2)
const products = [
  {
    id: 1,
    name: "Mechanical Keyboard",
    price: 80,
    category: "electronics",
    stock: 15,
  },
  {
    id: 2,
    name: "Wireless Mouse",
    price: 35,
    category: "electronics",
    stock: 40,
  },
  { id: 3, name: "Desk Lamp", price: 25, category: "home", stock: 0 },
  {
    id: 4,
    name: "Monitor 27-inch",
    price: 250,
    category: "electronics",
    stock: 8,
  },
  {
    id: 5,
    name: "Ergonomic Chair",
    price: 190,
    category: "furniture",
    stock: 5,
  },
];

let nextId = 6;

export function getAllProducts({
  category,
  inStock,
  sort,
  page = 1,
  limit = 10,
}) {
  // ننسخ المصفوفة حتى لا نعدّل الأصل أثناء الترتيب
  let result = [...products];

  // 1. Filtering (الفلترة)
  if (category) {
    result = result.filter(
      (p) => p.category.toLowerCase() === category.toLowerCase(),
    );
  }
  if (inStock === "true") {
    result = result.filter((p) => p.stock > 0);
  }

  // 2. Sorting (الترتيب: price للتصاعدي، -price للتنازلي)
  if (sort) {
    const isDesc = sort.startsWith("-");
    const field = isDesc ? sort.slice(1) : sort;

    if (field === "price" || field === "stock") {
      result.sort((a, b) =>
        isDesc ? b[field] - a[field] : a[field] - b[field],
      );
    }
  }

  // 3. Pagination (تقسيم الصفحات)
  const total = result.length;
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.max(1, Math.min(50, Number(limit) || 10)); // حد أقصى 50 لحماية السيرفر
  const startIndex = (pageNum - 1) * limitNum;
  const paginatedItems = result.slice(startIndex, startIndex + limitNum);

  return {
    items: paginatedItems,
    meta: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    },
  };
}

export function getProductById(id) {
  return products.find((p) => p.id === id) || null;
}

export function createProduct({ name, price, category, stock = 0 }) {
  const newProduct = {
    id: nextId++,
    name: name.trim(),
    price: Number(price),
    category: category.trim().toLowerCase(),
    stock: Number(stock),
  };
  products.push(newProduct);
  return newProduct;
}
export function decrementStock(id, quantity) {
  const product = products.find((p) => p.id === id);
  if (!product) return { error: "NOT_FOUND" };
  if (product.stock < quantity)
    return { error: "INSUFFICIENT_STOCK", available: product.stock };

  product.stock -= quantity;
  return { product };
}
