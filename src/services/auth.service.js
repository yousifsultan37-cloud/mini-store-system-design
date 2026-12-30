import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import db from "../db/database.js";

// في الإنتاج يُقرأ من متغير بيئة سري ولا يُكتب في الكود أبداً
export const JWT_SECRET =
  process.env.JWT_SECRET || "dev-only-super-secret-key-change-in-prod";
const JWT_EXPIRES_IN = "15m";

function signToken(user) {
  // نحفظ الحد الأدنى فقط في الـ Payload (لأنه مكشوف القراءة)
  return jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });
}

export async function registerUser({ name, email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  const existing = db
    .prepare("SELECT id FROM users WHERE email = ?")
    .get(normalizedEmail);
  if (existing) {
    return {
      error: "EMAIL_EXISTS",
      message: "An account with this email already exists",
    };
  }

  // تشفير أحادي الاتجاه (Hash + Salt) بتكلفة 10 دورات
  const passwordHash = await bcrypt.hash(password, 10);
  const createdAt = new Date().toISOString();

  // مهم أمنياً: نثبّت الدور دائماً كـ customer ولا نأخذ role من req.body أبداً (لمنع Privilege Escalation)
  const result = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, created_at)
       VALUES (?, ?, ?, 'customer', ?)`,
    )
    .run(name.trim(), normalizedEmail, passwordHash, createdAt);

  const user = {
    id: Number(result.lastInsertRowid),
    name: name.trim(),
    email: normalizedEmail,
    role: "customer",
  };

  return { user, token: signToken(user) };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const row = db
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(normalizedEmail);

  // نرجّع نفس رسالة الخطأ سواء الإيميل غلط أو الباسورد غلط (لمنع كشف الإيميلات المسجلة)
  if (!row) {
    return {
      error: "INVALID_CREDENTIALS",
      message: "Invalid email or password",
    };
  }

  const isMatch = await bcrypt.compare(password, row.password_hash);
  if (!isMatch) {
    return {
      error: "INVALID_CREDENTIALS",
      message: "Invalid email or password",
    };
  }

  const user = { id: row.id, name: row.name, email: row.email, role: row.role };
  return { user, token: signToken(user) };
}
