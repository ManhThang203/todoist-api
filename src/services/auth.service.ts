import { PrismaClientKnownRequestError } from "@prisma/client/runtime/client";

import { prisma } from "@/lib/prisma.js";
import { hashPassword, verifyPassword } from "@/lib/password.js";
import { signUserToken } from "@/lib/jwt.js";
import { serializeUser } from "@/lib/serialize.js";
import { AppError } from "@/lib/errors.js";

const USERNAME_MIN = 3;
const USERNAME_MAX = 32;

/**
 * Tạo tài khoản mới: băm mật khẩu, lưu DB, trả về JWT + thông tin user.
 * Ném AppError 409 nếu email hoặc username đã tồn tại (Prisma P2002).
 */
export async function register(username: string, email: string, password: string) {
  const passwordHash = await hashPassword(password);
  try {
    const user = await prisma.user.create({
      data: { username: username.trim(), email: email.trim(), passwordHash, timezone: "Asia/Ho_Chi_Minh" },
    });
    const token = signUserToken(user.id);
    return { token, user: serializeUser(user) };
  } catch (e) {
    if (e instanceof PrismaClientKnownRequestError && e.code === "P2002") {
      const target = (e.meta?.target as string[] | undefined) ?? [];
      if (target.includes("email")) {
        throw new AppError(409, "Email đã được sử dụng.", "EMAIL_TAKEN");
      }
      if (target.includes("username")) {
        throw new AppError(409, "Tên đăng nhập đã được sử dụng.", "USERNAME_TAKEN");
      }
      throw new AppError(409, "Dữ liệu đã tồn tại.", "DUPLICATE");
    }
    throw e;
  }
}

/**
 * Đăng nhập: tìm user theo email, so sánh mật khẩu, trả về JWT + thông tin user.
 * Luôn trả cùng message lỗi 401 cho cả email không tồn tại và mật khẩu sai — tránh enumeration.
 */
export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email: email.trim() } });
  if (!user?.passwordHash) {
    throw new AppError(401, "Email hoặc mật khẩu không đúng.", "INVALID_CREDENTIALS");
  }
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    throw new AppError(401, "Email hoặc mật khẩu không đúng.", "INVALID_CREDENTIALS");
  }
  const token = signUserToken(user.id);
  return { token, user: serializeUser(user) };
}

/**
 * Kiểm tra email hoặc username đã được sử dụng chưa — dùng cho live-validation ở form đăng ký.
 * Chỉ gọi DB khi chuỗi đủ dài và hợp lệ để tránh spam query.
 * Username sai format (quá ngắn/dài, ký tự đặc biệt) trả `available: true` ngay mà không cần query.
 */
export async function availability(email?: string, username?: string): Promise<{ available: boolean }> {
  const e = email?.trim();
  if (e !== undefined && e.length > 0) {
    const existing = await prisma.user.findUnique({ where: { email: e }, select: { id: true } });
    return { available: !existing };
  }
  const u = username?.trim();
  if (u !== undefined && u.length > 0) {
    if (u.length < USERNAME_MIN || u.length > USERNAME_MAX || !/^[a-zA-Z0-9_]+$/.test(u)) {
      return { available: true };
    }
    const existing = await prisma.user.findUnique({ where: { username: u }, select: { id: true } });
    return { available: !existing };
  }
  return { available: true };
}
