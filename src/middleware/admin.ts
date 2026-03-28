import type { NextFunction, Request, Response } from "express";

import { AppError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";

/**
 * Middleware kiểm tra quyền ADMIN.
 * Phải đặt sau `authRequired` (cần `req.userId` đã được set).
 * Trả 403 nếu user không có role ADMIN hoặc không tìm thấy trong DB.
 */
export async function adminRequired(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user || user.role !== "ADMIN") {
      next(new AppError(403, "Không có quyền truy cập.", "FORBIDDEN"));
      return;
    }
    next();
  } catch (e) {
    next(e);
  }
}
