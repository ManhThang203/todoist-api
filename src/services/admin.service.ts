import { prisma } from "@/lib/prisma.js";
import { AppError } from "@/lib/errors.js";
import { serializeUser } from "@/lib/serialize.js";

/**
 * Lấy danh sách user có phân trang, hỗ trợ tìm kiếm theo email (`q`).
 * Chỉ dành cho admin — controller phải đảm bảo qua middleware `adminRequired`.
 */
export async function listUsers(opts: {
  page?: number;
  limit?: number;
  q?: string;
}) {
  const page = Math.max(1, opts.page ?? 1);
  const limit = Math.min(100, Math.max(1, opts.limit ?? 20));
  const skip = (page - 1) * limit;
  const where =
    opts.q && opts.q.trim().length > 0
      ? { email: { contains: opts.q.trim() } }
      : {};
  const [rows, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      orderBy: { id: "asc" },
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);
  return {
    data: rows.map(serializeUser),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

/**
 * Lấy thông tin một user theo ID để admin thao tác.
 * Ném AppError 404 nếu không tìm thấy.
 */
export async function getUserById(userId: bigint) {
  const u = await prisma.user.findUnique({ where: { id: userId } });
  if (!u)
    throw new AppError(404, "Không tìm thấy người dùng.", "USER_NOT_FOUND");
  return serializeUser(u);
}
