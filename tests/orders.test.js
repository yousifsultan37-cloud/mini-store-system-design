import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import app from "../src/app.js";

describe("POST /api/v1/orders", () => {
  let authToken;

  // تسجيل الدخول مرة واحدة قبل الاختبارات
  beforeAll(async () => {
    const loginRes = await request(app).post("/api/v1/auth/login").send({
      email: "admin@ministore.com",
      password: "Admin123!",
    });

    expect(loginRes.status).toBe(200);
    authToken = loginRes.body.data.token;
  });

  it("يرفض الطلب بـ 401 عند عدم إرسال JWT Token", async () => {
    const res = await request(app)
      .post("/api/v1/orders")
      .send({ items: [{ productId: 2, quantity: 1 }] });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("يحسب الإجمالي من قاعدة البيانات بنجاح (201) عند إرسال بيانات سليمة", async () => {
    // المنتج رقم 2 (Wireless Mouse) سعره 35 ومخزونه 40
    const res = await request(app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${authToken}`)
      .send({ items: [{ productId: 2, quantity: 2 }] });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe("success");
    expect(res.body.data.totalPrice).toBe(70);
    expect(res.body.data.status).toBe("PENDING");
  });

  it("يرفض الطلب بـ 400 عند غياب المنتجات", async () => {
    const res = await request(app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${authToken}`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
