import { PrismaClientKnownRequestError } from "@prisma/client/runtime/client";

import { prisma } from "@/lib/prisma.js";
import { deleteUploadByPublicPath } from "@/lib/avatar-storage.js";
import { AppError } from "@/lib/errors.js";
import { serializeUser } from "@/lib/serialize.js";

/**
 * Chuyển Prisma P2002 (unique constraint) thành AppError 409 với message tiếng Việt.
 * Re-throw mọi lỗi khác để tầng trên xử lý.
 */
function handleUniqueError(e: unknown): never {
  if (e instanceof PrismaClientKnownRequestError && e.code === "P2002") {
    const target = (e.meta?.target as string[] | undefined) ?? [];
    if (target.includes("username")) {
      throw new AppError(409, "Tên đăng nhập đã được sử dụng.", "USERNAME_TAKEN");
    }
    if (target.includes("email")) {
      throw new AppError(409, "Email đã được sử dụng.", "EMAIL_TAKEN");
    }
    throw new AppError(409, "Dữ liệu đã tồn tại.", "DUPLICATE");
  }
  throw e;
}

/** Lấy thông tin profile của user theo ID, trả về shape JSON (không có passwordHash). */
export async function getProfile(userId: bigint) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return serializeUser(user);
}

/**
 * Cập nhật profile đơn giản (email, timezone, username) — dùng cho form-data không có file.
 * Ném AppError 409 nếu username hoặc email đã bị dùng.
 */
export async function updateProfile(
  userId: bigint,
  data: { email?: string; timezone?: string; username?: string }
) {
  try {
    const user = await prisma.user.update({
      where: { id: userId },
      data,
    });
    return serializeUser(user);
  } catch (e) {
    handleUniqueError(e);
  }
}

/**
 * Cập nhật profile qua JSON body — hỗ trợ xóa avatar (`clearAvatar: true`).
 * Khi xóa avatar: xóa file cũ trên disk trước rồi mới set null trong DB.
 */
export async function updateProfileJson(
  userId: bigint,
  patch: { email?: string; timezone?: string; username?: string; clearAvatar?: boolean }
) {
  const prev = await prisma.user.findUnique({ where: { id: userId }, select: { avatar: true } });

  const data: { email?: string; timezone?: string; username?: string; avatar?: null } = {};
  if (patch.email !== undefined) data.email = patch.email;
  if (patch.timezone !== undefined) data.timezone = patch.timezone;
  if (patch.username !== undefined) data.username = patch.username;
  if (patch.clearAvatar) {
    if (prev?.avatar) await deleteUploadByPublicPath(prev.avatar);
    data.avatar = null;
  }

  try {
    const user = await prisma.user.update({
      where: { id: userId },
      data,
    });
    return serializeUser(user);
  } catch (e) {
    handleUniqueError(e);
  }
}

/**
 * Cập nhật profile khi có upload avatar mới (multipart/form-data).
 * Xóa avatar cũ trên disk trước khi lưu path mới vào DB để tránh rác file.
 * `publicPath` là đường dẫn public (vd. `/uploads/avatars/123-1234.jpg`).
 */
export async function updateProfileWithAvatarFile(
  userId: bigint,
  publicPath: string,
  fields: { email?: string; timezone?: string; username?: string }
) {
  const prev = await prisma.user.findUnique({ where: { id: userId }, select: { avatar: true } });
  if (prev?.avatar) await deleteUploadByPublicPath(prev.avatar);

  const data: { avatar: string; email?: string; timezone?: string; username?: string } = { avatar: publicPath };
  const e = fields.email?.trim();
  const tz = fields.timezone?.trim();
  const u = fields.username?.trim();
  if (e) data.email = e;
  if (tz) data.timezone = tz;
  if (u) data.username = u;

  try {
    const user = await prisma.user.update({
      where: { id: userId },
      data,
    });
    return serializeUser(user);
  } catch (e) {
    handleUniqueError(e);
  }
}
