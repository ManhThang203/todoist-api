import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/client";

import { AppError } from "@/lib/errors.js";

/**
 * Error handler tập trung của Express — phải mount cuối cùng trong `app.ts`.
 * Xử lý theo thứ tự ưu tiên:
 * 1. MulterError (upload file quá lớn, không hợp lệ).
 * 2. AppError (lỗi nghiệp vụ — trả đúng statusCode + message tiếng Việt).
 * 3. PrismaClientKnownRequestError (P2002 unique, P2025 not found, P2021/P2022 schema drift).
 * 4. Lỗi MySQL thiếu cột/bảng do chưa migrate.
 * 5. Fallback 500 — log ra console, không lộ chi tiết cho client.
 */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      res.status(400).json({ message: "Ảnh quá lớn (tối đa 2MB).", code: "FILE_TOO_LARGE" });
      return;
    }
    res.status(400).json({ message: "Tải file không hợp lệ.", code: "UPLOAD" });
    return;
  }
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ message: err.message, code: err.code });
    return;
  }
  if (err instanceof PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      res.status(409).json({ message: "Dữ liệu đã tồn tại.", code: "UNIQUE_VIOLATION" });
      return;
    }
    if (err.code === "P2003") {
      res.status(400).json({ message: "Tham chiếu không hợp lệ.", code: "FOREIGN_KEY" });
      return;
    }
    if (err.code === "P2025") {
      res.status(404).json({ message: "Không tìm thấy bản ghi.", code: "NOT_FOUND" });
      return;
    }
    /** Bảng/cột không có trong DB — thường do chưa chạy migration sau khi đổi schema. */
    if (err.code === "P2021" || err.code === "P2022") {
      res.status(503).json({
        message:
          "Cơ sở dữ liệu chưa khớp schema Prisma. Trong thư mục todoist-api chạy: npx prisma migrate deploy (hoặc npm run db:migrate khi dev).",
        code: "SCHEMA_DRIFT",
      });
      return;
    }
  }
  /** MySQL 1054 / engine báo thiếu cột — thường do chưa migrate. */
  if (err instanceof Error) {
    const m = err.message;
    if (/1054|Unknown column|'Column'|does not exist in the current database/i.test(m)) {
      res.status(503).json({
        message:
          "Cơ sở dữ liệu chưa khớp schema (thiếu cột/bảng). Trong todoist-api: npx prisma migrate deploy",
        code: "SCHEMA_DRIFT",
      });
      return;
    }
  }
  console.error(err);
  res.status(500).json({ message: "Đã xảy ra lỗi máy chủ. Vui lòng thử lại sau.", code: "INTERNAL" });
}
