import type { NextFunction, Request, Response } from "express";
import { z } from "zod";

import { AppError } from "@/lib/errors.js";
import * as authService from "@/services/auth.service.js";

const usernameSchema = z
  .string()
  .min(3, "Tên đăng nhập cần ít nhất 3 ký tự.")
  .max(32, "Tên đăng nhập tối đa 32 ký tự.")
  .regex(/^[a-zA-Z0-9_]+$/, "Tên đăng nhập chỉ gồm chữ, số và dấu gạch dưới.");

const registerSchema = z.object({
  username: usernameSchema,
  email: z.string().email("Email không hợp lệ."),
  password: z.string().min(8, "Mật khẩu cần ít nhất 8 ký tự."),
});

const loginSchema = z.object({
  email: z.string().email("Email không hợp lệ."),
  password: z.string().min(1, "Nhập mật khẩu."),
});

/** POST /api/auth/register — Đăng ký tài khoản mới. Validate body, gọi service, trả 201 + JWT + user. */
/** Handler POST /api/auth/register: validate body, tạo tài khoản mới, trả 201 + JWT. */
export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = registerSchema.parse(req.body);
    const result = await authService.register(body.username, body.email, body.password);
    res.status(201).json(result);
  } catch (e) {
    if (e instanceof z.ZodError) {
      next(new AppError(400, e.issues[0]?.message ?? "Dữ liệu không hợp lệ.", "VALIDATION"));
      return;
    }
    next(e);
  }
}

/** POST /api/auth/login — Đăng nhập. Validate body, gọi service, trả 200 + JWT + user. */
/** Handler POST /api/auth/login: validate body, đăng nhập, trả JWT + thông tin user. */
export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = loginSchema.parse(req.body);
    const result = await authService.login(body.email, body.password);
    res.json(result);
  } catch (e) {
    if (e instanceof z.ZodError) {
      next(new AppError(400, e.issues[0]?.message ?? "Dữ liệu không hợp lệ.", "VALIDATION"));
      return;
    }
    next(e);
  }
}

/**
 * GET /api/auth/availability — Kiểm tra email hoặc username đã tồn tại chưa.
 * Yêu cầu đúng một tham số query: `?email=...` hoặc `?username=...`.
 * Trả `{ available: boolean }`.
 */
/**
 * Handler GET /api/auth/availability: kiểm tra email hoặc username còn khả dụng.
 * Yêu cầu đúng một trong hai query param; trả `{ available: boolean }`.
 */
export async function availability(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const emailRaw = typeof req.query.email === "string" ? req.query.email.trim() : "";
    const usernameRaw = typeof req.query.username === "string" ? req.query.username.trim() : "";

    if (!emailRaw && !usernameRaw) {
      next(new AppError(400, "Cần tham số email hoặc username.", "VALIDATION"));
      return;
    }

    if (emailRaw && usernameRaw) {
      next(new AppError(400, "Chỉ gửi một trong hai: email hoặc username.", "VALIDATION"));
      return;
    }

    if (emailRaw) {
      const parsed = z.string().email("Email không hợp lệ.").safeParse(emailRaw);
      if (!parsed.success) {
        next(new AppError(400, parsed.error.issues[0]?.message ?? "Email không hợp lệ.", "VALIDATION"));
        return;
      }
      const result = await authService.availability(parsed.data, undefined);
      res.json(result);
      return;
    }

    const result = await authService.availability(undefined, usernameRaw);
    res.json(result);
  } catch (e) {
    next(e);
  }
}
