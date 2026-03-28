import type { NextFunction, Request, Response } from "express";
import { z } from "zod";

import { AppError } from "@/lib/errors.js";
import { parseIdParam } from "@/lib/params.js";
import * as taskService from "@/services/task.service.js";

const viewEnum = z.enum(["today", "upcoming", "overdue"]);

/**
 * GET /api/tasks — Lấy danh sách task có phân trang.
 * Query params: `projectId`, `parentTaskId`, `view` (today|upcoming|overdue), `q`, `page`, `limit`.
 */
/**
 * Handler GET /api/tasks: lấy danh sách task có phân trang.
 * Query params: `projectId`, `parentTaskId`, `view` (today|upcoming|overdue), `q`, `page`, `limit`.
 */
export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const qSchema = z.object({
      projectId: z.string().optional(),
      parentTaskId: z.string().optional(),
      view: viewEnum.optional(),
      q: z.string().optional(),
      page: z.coerce.number().int().optional(),
      limit: z.coerce.number().int().optional(),
    });
    const q = qSchema.parse(req.query);

    let projectId: bigint | undefined;
    if (q.projectId !== undefined) {
      projectId = parseIdParam(q.projectId, "ID dự án");
    }

    let parentTaskId: bigint | null | undefined;
    if (q.parentTaskId !== undefined) {
      if (q.parentTaskId === "null" || q.parentTaskId === "") {
        parentTaskId = null;
      } else {
        parentTaskId = parseIdParam(q.parentTaskId, "ID công việc cha");
      }
    }

    const result = await taskService.listTasks(req.userId!, {
      projectId,
      parentTaskId,
      view: q.view,
      q: q.q,
      page: q.page,
      limit: q.limit,
    });
    res.json(result);
  } catch (e) {
    if (e instanceof z.ZodError) {
      next(new AppError(400, e.issues[0]?.message ?? "Dữ liệu không hợp lệ.", "VALIDATION"));
      return;
    }
    next(e);
  }
}

const createSchema = z.object({
  projectId: z.string().min(1),
  parentTaskId: z.string().nullable().optional(),
  title: z.string().min(1).max(500),
  description: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  dueTime: z.string().nullable().optional(),
  priority: z.number().int().min(1).max(4),
});

/** POST /api/tasks — Tạo task mới. Validate body, trả 201 + Task. */
/** Handler POST /api/tasks: tạo task mới trong project của user, trả 201 + task đã tạo. */
export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = createSchema.parse(req.body);
    const projectId = parseIdParam(body.projectId, "ID dự án");
    let parentTaskId: bigint | null | undefined;
    if (body.parentTaskId !== undefined && body.parentTaskId !== null) {
      parentTaskId = parseIdParam(body.parentTaskId, "ID công việc cha");
    } else if (body.parentTaskId === null) {
      parentTaskId = null;
    }
    const task = await taskService.createTask(req.userId!, {
      projectId,
      parentTaskId: parentTaskId ?? null,
      title: body.title,
      description: body.description,
      dueDate: body.dueDate,
      dueTime: body.dueTime,
      priority: body.priority,
    });
    res.status(201).json(task);
  } catch (e) {
    if (e instanceof z.ZodError) {
      next(new AppError(400, e.issues[0]?.message ?? "Dữ liệu không hợp lệ.", "VALIDATION"));
      return;
    }
    next(e);
  }
}

/** GET /api/tasks/:taskId — Lấy một task theo ID. */
/** Handler GET /api/tasks/:taskId: lấy thông tin một task theo ID, kiểm tra quyền sở hữu qua project. */
export async function getOne(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = parseIdParam(req.params.taskId!, "ID công việc");
    const task = await taskService.getTask(req.userId!, id);
    res.json(task);
  } catch (e) {
    next(e);
  }
}

const patchSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  description: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  dueTime: z.string().nullable().optional(),
  priority: z.number().int().min(1).max(4).optional(),
  completedAt: z.string().nullable().optional(),
  projectId: z.string().optional(),
  parentTaskId: z.string().nullable().optional(),
  sortOrder: z.number().int().optional(),
});

/** PATCH /api/tasks/:taskId — Cập nhật task (partial). Trả 400 nếu body rỗng. */
/**
 * Handler PATCH /api/tasks/:taskId: cập nhật một phần task (title, dueDate, priority, v.v.).
 * Hỗ trợ chuyển task sang project khác hoặc thay đổi task cha trong cùng request.
 */
export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = parseIdParam(req.params.taskId!, "ID công việc");
    const body = patchSchema.parse(req.body);
    if (Object.keys(body).length === 0) {
      throw new AppError(400, "Không có trường nào để cập nhật.", "EMPTY_PATCH");
    }
    const patch: Parameters<typeof taskService.updateTask>[2] = {};
    if (body.title !== undefined) patch.title = body.title;
    if (body.description !== undefined) patch.description = body.description;
    if (body.dueDate !== undefined) patch.dueDate = body.dueDate;
    if (body.dueTime !== undefined) patch.dueTime = body.dueTime;
    if (body.priority !== undefined) patch.priority = body.priority;
    if (body.completedAt !== undefined) patch.completedAt = body.completedAt;
    if (body.sortOrder !== undefined) patch.sortOrder = body.sortOrder;
    if (body.projectId !== undefined) patch.projectId = parseIdParam(body.projectId, "ID dự án");
    if (body.parentTaskId !== undefined) {
      patch.parentTaskId =
        body.parentTaskId === null ? null : parseIdParam(body.parentTaskId, "ID công việc cha");
    }
    const task = await taskService.updateTask(req.userId!, id, patch);
    res.json(task);
  } catch (e) {
    if (e instanceof z.ZodError) {
      next(new AppError(400, e.issues[0]?.message ?? "Dữ liệu không hợp lệ.", "VALIDATION"));
      return;
    }
    next(e);
  }
}

/** POST /api/tasks/:taskId/toggle-complete — Toggle trạng thái hoàn thành/chưa hoàn thành của task. */
/** Handler POST /api/tasks/:taskId/toggle-complete: đánh dấu hoàn thành hoặc bỏ hoàn thành task. */
export async function toggleComplete(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = parseIdParam(req.params.taskId!, "ID công việc");
    const task = await taskService.toggleTaskComplete(req.userId!, id);
    res.json(task);
  } catch (e) {
    next(e);
  }
}

/** DELETE /api/tasks/:taskId/tree — Xóa task cùng toàn bộ cây sub-task. Trả 204. */
/** Handler DELETE /api/tasks/:taskId/tree: xóa task và toàn bộ cây sub-task, trả 204. */
export async function removeTree(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = parseIdParam(req.params.taskId!, "ID công việc");
    await taskService.deleteTaskTree(req.userId!, id);
    res.status(204).send();
  } catch (e) {
    next(e);
  }
}

/** DELETE /api/tasks/:taskId — Xóa task đơn lẻ. Trả 409 nếu còn sub-task, 204 khi thành công. */
/** Handler DELETE /api/tasks/:taskId: xóa task đơn lẻ; trả 409 nếu còn sub-task, 204 nếu thành công. */
export async function remove(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = parseIdParam(req.params.taskId!, "ID công việc");
    await taskService.deleteTask(req.userId!, id);
    res.status(204).send();
  } catch (e) {
    next(e);
  }
}
