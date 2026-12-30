import * as authService from "../services/auth.service.js";

export async function register(req, res) {
  const { name, email, password } = req.body;

  if (
    !name?.trim() ||
    !email?.includes("@") ||
    typeof password !== "string" ||
    password.length < 6
  ) {
    return res.status(400).json({
      status: "error",
      error: {
        code: "VALIDATION_ERROR",
        message:
          'Valid "name", "email", and "password" (min 6 chars) are required',
      },
    });
  }

  const result = await authService.registerUser({ name, email, password });

  if (result.error === "EMAIL_EXISTS") {
    return res.status(409).json({
      status: "error",
      error: { code: result.error, message: result.message },
    });
  }

  res.status(201).json({ status: "success", data: result });
}

export async function login(req, res) {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      status: "error",
      error: {
        code: "VALIDATION_ERROR",
        message: '"email" and "password" are required',
      },
    });
  }

  const result = await authService.loginUser({ email, password });

  if (result.error === "INVALID_CREDENTIALS") {
    return res.status(401).json({
      status: "error",
      error: { code: result.error, message: result.message },
    });
  }

  res.status(200).json({ status: "success", data: result });
}
