import { prisma } from "@/lib/prisma.js";
import { AppError } from "@/lib/errors.js";
import { serializeProject } from "@/lib/serialize.js";
import { slugify, uniqueProjectSlug } from "@/lib/slug.js";

/** Lấy toàn bộ project của user, sắp xếp theo `sortOrder` rồi `id`. */
export async function listProjects(userId: bigint) {
  const rows = await prisma.project.findMany({
    where: { userId },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  });
  return rows.map(serializeProject);
}

/**
 * Tạo project mới cho user: sinh slug từ tên (có hậu tố số nếu trùng),
 * `sortOrder` bằng số project hiện có để đặt cuối danh sách.
 */
export async function createProject(userId: bigint, input: { name: string; color: string }) {
  const count = await prisma.project.count({ where: { userId } });
  const existing = await prisma.project.findMany({
    where: { userId },
    select: { slug: true },
  });
  const used = new Set(existing.map((p) => p.slug));
  const slug = uniqueProjectSlug(slugify(input.name), used);
  const p = await prisma.project.create({
    data: {
      userId,
      name: input.name,
      color: input.color,
      slug,
      sortOrder: count,
    },
  });
  return serializeProject(p);
}

/**
 * Lấy một project theo ID, kiểm tra quyền sở hữu của user.
 * Ném AppError 404 nếu không tìm thấy hoặc không thuộc user.
 */
export async function getProject(userId: bigint, projectId: bigint) {
  const p = await prisma.project.findFirst({
    where: { id: projectId, userId },
  });
  if (!p) throw new AppError(404, "Không tìm thấy dự án.", "PROJECT_NOT_FOUND");
  return serializeProject(p);
}

/**
 * Cập nhật project (name, color, sortOrder).
 * Khi đổi tên: tự động sinh slug mới, đảm bảo không trùng với project khác của cùng user.
 */
export async function updateProject(
  userId: bigint,
  projectId: bigint,
  patch: Partial<{ name: string; color: string; sortOrder: number }>
) {
  await getProject(userId, projectId);
  let slug: string | undefined;
  if (patch.name !== undefined) {
    const siblings = await prisma.project.findMany({
      where: { userId, NOT: { id: projectId } },
      select: { slug: true },
    });
    const used = new Set(siblings.map((s) => s.slug));
    slug = uniqueProjectSlug(slugify(patch.name), used);
  }
  const p = await prisma.project.update({
    where: { id: projectId },
    data: {
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.color !== undefined ? { color: patch.color } : {}),
      ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
      ...(slug !== undefined ? { slug } : {}),
    },
  });
  return serializeProject(p);
}

/**
 * Xóa project (và cascade xóa các task liên quan theo schema DB).
 * Kiểm tra quyền sở hữu trước khi xóa.
 */
export async function deleteProject(userId: bigint, projectId: bigint) {
  await getProject(userId, projectId);
  await prisma.project.delete({ where: { id: projectId } });
}
