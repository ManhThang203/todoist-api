import fs from "fs";
import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import path from "path";

import { AppError } from "@/lib/errors.js";

const avatarsDir = path.join(process.cwd(), "uploads", "avatars");

/** Tạo thư mục `uploads/avatars/` nếu chưa tồn tại (đồng bộ, gọi trước khi multer lưu file). */
function ensureDir(): void {
  fs.mkdirSync(avatarsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureDir();
    cb(null, avatarsDir);
  },
  filename: (req, file, cb) => {
    const uid = req.userId!.toString();
    const ext = path.extname(file.originalname).toLowerCase() || ".jpg";
    const safeExt = [".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(ext) ? ext : ".jpg";
    cb(null, `${uid}-${Date.now()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /^image\/(jpeg|png|webp|gif)$/i.test(file.mimetype);
    if (!ok) {
      cb(new AppError(400, "Chỉ chấp nhận ảnh JPEG, PNG, WebP hoặc GIF.", "VALIDATION"));
      return;
    }
    cb(null, true);
  },
});

/**
 * Middleware có điều kiện: chỉ chạy multer upload khi request là `multipart/form-data`.
 * Với JSON PATCH request, bỏ qua để tránh multer parse body và phá vỡ `req.body`.
 */
export function patchMeMultipart(req: Request, res: Response, next: NextFunction): void {
  const ct = req.headers["content-type"] ?? "";
  if (ct.includes("multipart/form-data")) {
    upload.single("avatar")(req, res, (err: unknown) => {
      if (err) {
        next(err);
        return;
      }
      next();
    });
    return;
  }
  next();
}
