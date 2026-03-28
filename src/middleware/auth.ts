import type { NextFunction, Request, Response } from "express";

import { verifyUserToken } from "@/lib/jwt.js";

/**
 * Middleware xác thực JWT.
 * Đọc header `Authorization: Bearer <token>`, xác minh và gán `req.userId`.
 * Trả 401 nếu thiếu header hoặc token không hợp lệ/hết hạn.
 */
export function authRequired(req: Request, res: Response, next: NextFunction): void {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) {
    res.status(401).json({ message: "Yêu cầu đăng nhập.", code: "UNAUTHORIZED" });
    return;
  }
  const token = h.slice(7);
  try {
    req.userId = verifyUserToken(token);
    next();
  } catch {
    res.status(401).json({ message: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.", code: "INVALID_TOKEN" });
  }
}
