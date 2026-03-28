import type { Prisma } from "@/generated/prisma/client.ts";
import { prisma } from "@/lib/prisma.js";
import { AppError } from "@/lib/errors.js";
import { parseIsoDate, parseTimeOnly, serializeTask } from "@/lib/serialize.js";
import {
  isTaskOverdueForUser,
  viewDateRange,
  type TaskViewFilter,
  userLocalDateString,
} from "@/lib/date-views.js";

/** Kiểm tra project tồn tại và thuộc userId. Ném AppError 404 nếu không hợp lệ. */
async function ensureProjectOwned(userId: bigint, projectId: bigint) {
  const p = await prisma.project.findFirst({ where: { id: projectId, userId } });
  if (!p) throw new AppError(404, "Không tìm thấy dự án.", "PROJECT_NOT_FOUND");
  return p;
}

/**
 * Lấy Prisma Task entity thô (chưa serialize) với kiểm tra quyền sở hữu qua quan hệ project → userId.
 * Ném AppError 404 nếu task không tồn tại hoặc không thuộc user.
 */
async function getTaskRaw(userId: bigint, taskId: bigint) {
  const t = await prisma.task.findFirst({
    where: {
      id: taskId,
      project: { userId },
    },
  });
  if (!t) throw new AppError(404, "Không tìm thấy công việc.", "TASK_NOT_FOUND");
  return t;
}

/**
 * Lấy danh sách task có phân trang, hỗ trợ lọc theo:
 * - `projectId`: chỉ task trong project đó.
 * - `parentTaskId`: chỉ sub-task của task cha (null = task gốc).
 * - `view`: "today" | "upcoming" | "overdue" — lọc theo dueDate.
 * - `q`: tìm kiếm full-text trên title và description.
 *
 * View "overdue" cần xử lý riêng: lấy hết rồi filter in-memory bằng `isTaskOverdueForUser`
 * vì logic phụ thuộc timezone user và dueTime không thể biểu diễn đơn giản bằng Prisma WHERE.
 */
export async function listTasks(
  userId: bigint,
  opts: {
    projectId?: bigint;
    parentTaskId?: bigint | null;
    view?: TaskViewFilter;
    q?: string;
    page?: number;
    limit?: number;
  }
) {
  const page = Math.max(1, opts.page ?? 1);
  const limit = Math.min(100, Math.max(1, opts.limit ?? 50));
  const skip = (page - 1) * limit;

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });

  const orderBy = [{ projectId: "asc" as const }, { parentTaskId: "asc" as const }, { sortOrder: "asc" as const }, { id: "asc" as const }];

  if (opts.view === "overdue") {
    const todayStr = userLocalDateString(user.timezone);
    const todayDate = parseIsoDate(todayStr);
    const overdueLoose: Prisma.TaskWhereInput = {
      completedAt: null,
      dueDate: { not: null },
      OR: [
        { dueDate: { lt: todayDate } },
        { AND: [{ dueDate: { equals: todayDate } }, { dueTime: { not: null } }] },
      ],
    };

    const andParts: Prisma.TaskWhereInput[] = [{ project: { userId } }, overdueLoose];

    if (opts.projectId !== undefined) {
      await ensureProjectOwned(userId, opts.projectId);
      andParts.push({ projectId: opts.projectId });
    }

    if (opts.parentTaskId !== undefined) {
      andParts.push({ parentTaskId: opts.parentTaskId });
    }

    if (opts.q && opts.q.trim()) {
      const term = opts.q.trim();
      andParts.push({ OR: [{ title: { contains: term } }, { description: { contains: term } }] });
    }

    const where: Prisma.TaskWhereInput = { AND: andParts };

    const now = new Date();
    const all = await prisma.task.findMany({
      where,
      orderBy,
    });
    const filtered = all.filter((t) => isTaskOverdueForUser(t, user.timezone, now));
    const total = filtered.length;
    const rows = filtered.slice(skip, skip + limit);

    return {
      data: rows.map(serializeTask),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  const where: Prisma.TaskWhereInput = {
    project: { userId },
  };

  if (opts.projectId !== undefined) {
    await ensureProjectOwned(userId, opts.projectId);
    where.projectId = opts.projectId;
  }

  if (opts.parentTaskId !== undefined) {
    where.parentTaskId = opts.parentTaskId;
  }

  if (opts.view) {
    const vr = viewDateRange(opts.view, user.timezone);
    where.completedAt = vr.completedAt;
    where.dueDate = vr.dueDate as Prisma.DateTimeNullableFilter | undefined;
  }

  if (opts.q && opts.q.trim()) {
    const term = opts.q.trim();
    where.OR = [{ title: { contains: term } }, { description: { contains: term } }];
  }

  const [rows, total] = await prisma.$transaction([
    prisma.task.findMany({
      where,
      orderBy,
      skip,
      take: limit,
    }),
    prisma.task.count({ where }),
  ]);

  return {
    data: rows.map(serializeTask),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

/**
 * Tạo task mới trong project của user.
 * Các kiểm tra:
 * - Project phải thuộc user.
 * - Nếu có parentTask: phải cùng project với task mới.
 * - Priority phải trong khoảng 1–4.
 * `sortOrder` tự động đặt cuối danh sách (bằng số anh em hiện có cùng parent).
 */
export async function createTask(
  userId: bigint,
  input: {
    projectId: bigint;
    parentTaskId?: bigint | null;
    title: string;
    description?: string | null;
    dueDate?: string | null;
    dueTime?: string | null;
    priority: number;
  }
) {
  await ensureProjectOwned(userId, input.projectId);

  if (input.parentTaskId) {
    const parent = await getTaskRaw(userId, input.parentTaskId);
    if (parent.projectId !== input.projectId) {
      throw new AppError(400, "Công việc cha phải cùng dự án.", "PARENT_PROJECT_MISMATCH");
    }
  }

  const siblings = await prisma.task.count({
    where: {
      projectId: input.projectId,
      parentTaskId: input.parentTaskId ?? null,
    },
  });

  if (input.priority < 1 || input.priority > 4) {
    throw new AppError(400, "Độ ưu tiên phải từ 1 đến 4.", "INVALID_PRIORITY");
  }

  let dueDate: Date | null = null;
  if (input.dueDate) {
    dueDate = parseIsoDate(input.dueDate);
  }
  const dueTime = parseTimeOnly(input.dueTime ?? null);

  const t = await prisma.task.create({
    data: {
      projectId: input.projectId,
      parentTaskId: input.parentTaskId ?? null,
      title: input.title,
      description: input.description ?? null,
      dueDate,
      dueTime,
      priority: input.priority,
      sortOrder: siblings,
    },
  });
  return serializeTask(t);
}

/** Lấy thông tin một task theo ID, kiểm tra quyền sở hữu, trả về shape JSON. */
export async function getTask(userId: bigint, taskId: bigint) {
  const t = await getTaskRaw(userId, taskId);
  return serializeTask(t);
}

/**
 * Cập nhật task (partial update — chỉ các field được truyền vào).
 * Kiểm tra tính nhất quán:
 * - Nếu chuyển project: project mới phải thuộc user.
 * - Nếu đổi parentTask: parent phải cùng project đích.
 * - Priority nếu có phải từ 1–4.
 * Chỉ update field được truyền (undefined = bỏ qua, không ghi đè DB).
 */
export async function updateTask(
  userId: bigint,
  taskId: bigint,
  patch: Partial<{
    title: string;
    description: string | null;
    dueDate: string | null;
    dueTime: string | null;
    priority: number;
    completedAt: string | null;
    projectId: bigint;
    parentTaskId: bigint | null;
    sortOrder: number;
  }>
) {
  const existing = await getTaskRaw(userId, taskId);

  if (patch.projectId !== undefined && patch.projectId !== existing.projectId) {
    await ensureProjectOwned(userId, patch.projectId);
  }

  const nextProjectId = patch.projectId ?? existing.projectId;

  if (patch.parentTaskId !== undefined && patch.parentTaskId !== null) {
    const parent = await getTaskRaw(userId, patch.parentTaskId);
    if (parent.projectId !== nextProjectId) {
      throw new AppError(400, "Công việc cha phải cùng dự án.", "PARENT_PROJECT_MISMATCH");
    }
  }

  if (patch.priority !== undefined && (patch.priority < 1 || patch.priority > 4)) {
    throw new AppError(400, "Độ ưu tiên phải từ 1 đến 4.", "INVALID_PRIORITY");
  }

  let dueDate: Date | null | undefined;
  if (patch.dueDate !== undefined) {
    dueDate = patch.dueDate ? parseIsoDate(patch.dueDate) : null;
  }

  let dueTime: Date | null | undefined;
  if (patch.dueTime !== undefined) {
    dueTime = patch.dueTime ? parseTimeOnly(patch.dueTime) : null;
  }

  let completedAt: Date | null | undefined;
  if (patch.completedAt !== undefined) {
    completedAt = patch.completedAt ? new Date(patch.completedAt) : null;
  }

  const t = await prisma.task.update({
    where: { id: taskId },
    data: {
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.description !== undefined ? { description: patch.description } : {}),
      ...(dueDate !== undefined ? { dueDate } : {}),
      ...(dueTime !== undefined ? { dueTime } : {}),
      ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
      ...(completedAt !== undefined ? { completedAt } : {}),
      ...(patch.projectId !== undefined ? { projectId: patch.projectId } : {}),
      ...(patch.parentTaskId !== undefined ? { parentTaskId: patch.parentTaskId } : {}),
      ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
    },
  });
  return serializeTask(t);
}

/**
 * Toggle trạng thái hoàn thành của task:
 * - Nếu chưa hoàn thành → set `completedAt = now`.
 * - Nếu đã hoàn thành → set `completedAt = null`.
 */
export async function toggleTaskComplete(userId: bigint, taskId: bigint) {
  const t = await getTaskRaw(userId, taskId);
  const completedAt = t.completedAt ? null : new Date();
  const updated = await prisma.task.update({
    where: { id: taskId },
    data: { completedAt },
  });
  return serializeTask(updated);
}

/**
 * Xóa một task đơn lẻ.
 * Ném AppError 409 nếu task còn sub-task — buộc client phải gọi `deleteTaskTree` hoặc di chuyển sub-task trước.
 */
export async function deleteTask(userId: bigint, taskId: bigint) {
  await getTaskRaw(userId, taskId);
  const children = await prisma.task.count({ where: { parentTaskId: taskId } });
  if (children > 0) {
    throw new AppError(
      409,
      "Vẫn còn công việc con. Hãy xóa hoặc di chuyển chúng trước.",
      "HAS_CHILDREN"
    );
  }
  await prisma.task.delete({ where: { id: taskId } });
}

/**
 * Thu thập đệ quy tất cả ID của sub-task trong cây con bắt đầu từ `rootId`.
 * Trả về mảng ID theo thứ tự lá trước, cha sau — để xóa đúng thứ tự (tránh foreign key).
 */
async function collectSubtreeIds(rootId: bigint): Promise<bigint[]> {
  const kids = await prisma.task.findMany({
    where: { parentTaskId: rootId },
    select: { id: true },
  });
  const out: bigint[] = [];
  for (const k of kids) {
    out.push(...(await collectSubtreeIds(k.id)), k.id);
  }
  return out;
}

/**
 * Xóa task gốc và toàn bộ cây con trong một transaction.
 * Dùng khi task có sub-task và user chọn "xóa tất cả".
 * Xóa theo thứ tự lá → gốc để tránh vi phạm foreign key constraint.
 */
export async function deleteTaskTree(userId: bigint, taskId: bigint) {
  await getTaskRaw(userId, taskId);
  const desc = await collectSubtreeIds(taskId);
  const ids = [...desc, taskId];
  await prisma.$transaction(async (tx) => {
    for (const id of ids) {
      await tx.task.delete({ where: { id } });
    }
  });
}

export { userLocalDateString };
