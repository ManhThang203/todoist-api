import type { Project, Task, User } from "@/generated/prisma/client.ts";

/** Chuyển BigInt ID sang string để JSON-safe (JSON.stringify không hỗ trợ BigInt trực tiếp). */
export function idToString(id: bigint): string {
  return id.toString();
}

/** Serialize Prisma User entity thành shape JSON gửi về client, loại bỏ `passwordHash`. */
export function serializeUser(u: User) {
  return {
    id: idToString(u.id),
    email: u.email,
    username: u.username,
    timezone: u.timezone,
    avatar: u.avatar ?? null,
    role: u.role,
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
  };
}

/** Serialize Prisma Project entity thành shape JSON gửi về client. */
export function serializeProject(p: Project) {
  return {
    id: idToString(p.id),
    userId: idToString(p.userId),
    name: p.name,
    slug: p.slug,
    color: p.color,
    sortOrder: p.sortOrder,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

/** DATE @db.Date — format YYYY-MM-DD theo UTC date parts (Prisma/MySQL DATE). */
export function formatDateOnly(d: Date | null): string | null {
  if (!d) return null;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** TIME @db.Time — HH:mm 24h */
export function formatTimeOnly(d: Date | null): string | null {
  if (!d) return null;
  const h = String(d.getUTCHours()).padStart(2, "0");
  const m = String(d.getUTCMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

/** Serialize Prisma Task entity thành shape JSON gửi về client, chuẩn hóa date/time sang string. */
export function serializeTask(t: Task) {
  return {
    id: idToString(t.id),
    projectId: idToString(t.projectId),
    parentTaskId: t.parentTaskId === null ? null : idToString(t.parentTaskId),
    title: t.title,
    description: t.description,
    dueDate: formatDateOnly(t.dueDate),
    dueTime: formatTimeOnly(t.dueTime),
    priority: t.priority,
    completedAt: t.completedAt ? t.completedAt.toISOString() : null,
    sortOrder: t.sortOrder,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

/**
 * Chuyển chuỗi `YYYY-MM-DD` thành Date UTC midnight — dùng cho cột `@db.Date` của Prisma/MySQL.
 * Gắn `T00:00:00.000Z` để tránh lệch ngày do timezone local.
 */
export function parseIsoDate(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`);
}

/**
 * Chuyển chuỗi `HH:mm` thành Date UTC epoch (1970-01-01 HH:mm) — dùng cho cột `@db.Time` của MySQL.
 * Trả `null` nếu chuỗi rỗng, null, hoặc sai format.
 */
export function parseTimeOnly(s: string | null | undefined): Date | null {
  if (!s) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return new Date(Date.UTC(1970, 0, 1, h, min, 0));
}
