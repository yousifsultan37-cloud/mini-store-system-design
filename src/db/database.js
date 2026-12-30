import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import bcrypt from "bcryptjs";

const DB_PATH = process.env.DB_PATH || "store.db";

// التأكد من وجود مجلد قاعدة البيانات قبل فتحها
if (DB_PATH !== ":memory:") {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
}

const db = new DatabaseSync(DB_PATH);

// تفعيل فحص العلاقات (Foreign Keys)
db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA busy_timeout = 5000;");

// إنشاء الجداول لو مش موجودة
db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    category TEXT NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    user_name TEXT NOT NULL,
    rating INTEGER NOT NULL,
    comment TEXT DEFAULT '',
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    total_price REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    product_name TEXT NOT NULL,
    unit_price REAL NOT NULL,
    quantity INTEGER NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id)
  );

  CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    payload TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 3,
    last_error TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer',
    created_at TEXT NOT NULL
  );
`);

// إدخال بيانات أولية (Seed) مرة واحدة فقط لو الجدول فاضي
const { count } = db.prepare("SELECT COUNT(*) AS count FROM products").get();

if (count === 0) {
  const insertProduct = db.prepare(
    "INSERT INTO products (name, price, category, stock) VALUES (?, ?, ?, ?)",
  );

  insertProduct.run("Mechanical Keyboard", 80, "electronics", 15);
  insertProduct.run("Wireless Mouse", 35, "electronics", 40);
  insertProduct.run("Desk Lamp", 25, "home", 0);
  insertProduct.run("Monitor 27-inch", 250, "electronics", 8);
  insertProduct.run("Ergonomic Chair", 190, "furniture", 5);

  const insertReview = db.prepare(
    "INSERT INTO reviews (product_id, user_name, rating, comment) VALUES (?, ?, ?, ?)",
  );

  insertReview.run(1, "Ahmed", 5, "Great tactile keys");
  insertReview.run(1, "Sara", 4, "A bit loud, but solid build");
}

// Migration آمنة: إضافة عمود user_id لجدول orders لو مش موجود
const orderColumns = db.prepare("PRAGMA table_info(orders)").all();

if (!orderColumns.some((col) => col.name === "user_id")) {
  db.exec("ALTER TABLE orders ADD COLUMN user_id INTEGER;");
}

// إنشاء حساب Admin افتراضي مرة واحدة فقط للاختبار
const existingAdmin = db
  .prepare("SELECT id FROM users WHERE email = ?")
  .get("admin@ministore.com");

if (!existingAdmin) {
  const adminHash = bcrypt.hashSync("Admin123!", 10);

  db.prepare(
    `INSERT INTO users (name, email, password_hash, role, created_at)
     VALUES (?, ?, ?, 'admin', ?)`,
  ).run(
    "Store Admin",
    "admin@ministore.com",
    adminHash,
    new Date().toISOString(),
  );
}

export default db;
