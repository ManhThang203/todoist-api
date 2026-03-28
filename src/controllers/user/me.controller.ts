import type { NextFunction, Request, Response } from "express";
import { z } from "zod";

import { AppError } from "@/lib/errors.js";
import * as userProfileService from "@/services/user-profile.service.js";

const usernamePatchSchema = z
  .string()
  .min(3, "Tên đăng nhập cần ít nhất 3 ký tự.")
  .max(32, "Tên đăng nhập tối đa 32 ký tự.")
  .regex(/^[a-zA-Z0-9_]+$/, "Tên đăng nhập chỉ gồm chữ, số và dấu gạch dưới.");

const patchJsonSchema = z.object({
  email: z.string().email().optional(),
  username: usernamePatchSchema.optional(),
  timezone: z.string().min(1).max(64).optional(),
  avatar: z.null().optional(),
});

/** GET /api/me — Trả về thông tin profile của user đang đăng nhập. */
/** Handler GET /api/me: trả thông tin profile của user đang đăng nhập. */
export async function getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await userProfileService.getProfile(req.userId!);
    res.json(user);
  } catch (e) {
    next(e);
  }
}

/**
 * PATCH /api/me — Cập nhật profile user đang đăng nhập.
 * Xử lý hai loại request:
 * - `multipart/form-data`: có thể kèm file avatar (`req.file`), đọc fields từ `req.body`.
 * - `application/json`: parse body theo `patchJsonSchema`; `avatar: null` = xóa avatar.
 * Trả lỗi 400 nếu không có field nào để cập nhật.
 */
/**
 * Handler PATCH /api/me: cập nhật profile user.
 * - `multipart/form-data`: hỗ trợ upload avatar mới (field `avatar`) kèm các field text.
 * - `application/json`: cập nhật email, username, timezone; `avatar: null` để xóa avatar.
 */
export async function patchMe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.userId!;

    if (req.is("multipart/form-data")) {
      const file = req.file;
      const body = req.body as Record<string, string>;

      if (file) {
        const publicPath = `/uploads/avatars/${file.filename}`;
        const user = await userProfileService.updateProfileWithAvatarFile(userId, publicPath, {
          email: body.email,
          timezone: body.timezone,
          username: body.username,
        });
        res.json(user);
        return;
      }

      const email = typeof body.email === "string" ? body.email.trim() : "";
      const timezone = typeof body.timezone === "string" ? body.timezone.trim() : "";
      const username = typeof body.username === "string" ? body.username.trim() : "";
      const patch: { email?: string; timezone?: string; username?: string } = {};
      if (email) patch.email = email;
      if (timezone) patch.timezone = timezone;
      if (username) patch.username = username;
      if (Object.keys(patch).length === 0) {
        throw new AppError(400, "Không có trường nào để cập nhật.", "EMPTY_PATCH");
      }
      const user = await userProfileService.updateProfile(userId, patch);
      res.json(user);
      return;
    }

    const body = patchJsonSchema.parse(req.body);
    let n = 0;
    if (body.email !== undefined) n += 1;
    if (body.username !== undefined) n += 1;
    if (body.timezone !== undefined) n += 1;
    if (body.avatar === null) n += 1;
    if (n === 0) {
      throw new AppError(400, "Không có trường nào để cập nhật.", "EMPTY_PATCH");
    }

    const user = await userProfileService.updateProfileJson(userId, {
      email: body.email,
      username: body.username,
      timezone: body.timezone,
      clearAvatar: body.avatar === null,
    });
    res.json(user);
  } catch (e) {
    if (e instanceof z.ZodError) {
      next(new AppError(400, e.issues[0]?.message ?? "Dữ liệu không hợp lệ.", "VALIDATION"));
      return;
    }
    next(e);
  }
}
