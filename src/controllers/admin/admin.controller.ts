import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { z } from "zod";

import { AppError } from "@/lib/errors.js";
import { parseIdParam } from "@/lib/params.js";
import * as adminService from "@/services/admin.service.js";
import * as projectService from "@/services/project.service.js";
import * as taskService from "@/services/task.service.js";

/** Đọc và parse `:userId` từ URL params — dùng chung cho mọi route admin theo user. */
/** Parse và validate `userId` từ route params của admin; ném AppError 400 nếu thiếu hoặc sai format. */
function targetUserIdFrom(req: Request): bigint {
  const raw = (req.params as { userId?: string }).userId;
  if (!raw) throw new AppError(400, "Thiếu ID người dùng.", "INVALID_ID");
  return parseIdParam(raw, "ID người dùng");
}

const listUsersQuery = z.object({
  q: z.string().optional(),
  page: z.coerce.number().int().optional(),
  limit: z.coerce.number().int().optional(),
});

/** GET /api/admin/users — Lấy danh sách user có phân trang, hỗ trợ tìm kiếm theo email (`?q=`). */
/** Handler GET /api/admin/users: danh sách user có phân trang, hỗ trợ tìm kiếm theo email (`q`). */
export async function listUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const q = listUsersQuery.parse(req.query);
    const result = await adminService.listUsers({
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

const projectCreateSchema = z.object({
  name: z.string().min(1).max(255),
  color: z.string().min(1).max(32),
});

const projectPatchSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  color: z.string().min(1).max(32).optional(),
  sortOrder: z.number().int().optional(),
});

/**
 * Sub-router cho project của một user cụ thể: `GET|POST /api/admin/users/:userId/projects`
 * và `GET|PATCH|DELETE /api/admin/users/:userId/projects/:projectId`.
 * `mergeParams: true` để kế thừa `:userId` từ router cha.
 */
/**
 * Sub-router cho `/api/admin/users/:userId/projects` — quản lý project của một user cụ thể.
 * Hỗ trợ: GET / (list), POST / (create), GET /:projectId, PATCH /:projectId, DELETE /:projectId.
 */
export const projectsForUser = Router({ mergeParams: true });

/** GET /api/admin/users/:userId/projects — Lấy danh sách project của user được chỉ định. */
projectsForUser.get("/", async (req, res, next) => {
  try {
    const targetUserId = targetUserIdFrom(req);
    await adminService.getUserById(targetUserId);
    const data = await projectService.listProjects(targetUserId);
    res.json({ data });
  } catch (e) {
    next(e);
  }
});

/** POST /api/admin/users/:userId/projects — Tạo project mới cho user được chỉ định. */
projectsForUser.post("/", async (req, res, next) => {
  try {
    const targetUserId = targetUserIdFrom(req);
    await adminService.getUserById(targetUserId);
    const body = projectCreateSchema.parse(req.body);
    const project = await projectService.createProject(targetUserId, body);
    res.status(201).json(project);
  } catch (e) {
    if (e instanceof z.ZodError) {
      next(new AppError(400, e.issues[0]?.message ?? "Dữ liệu không hợp lệ.", "VALIDATION"));
      return;
    }
    next(e);
  }
});

/** GET /api/admin/users/:userId/projects/:projectId — Lấy một project của user. */
projectsForUser.get("/:projectId", async (req, res, next) => {
  try {
    const targetUserId = targetUserIdFrom(req);
    await adminService.getUserById(targetUserId);
    const id = parseIdParam((req.params as { projectId: string }).projectId, "ID dự án");
    const project = await projectService.getProject(targetUserId, id);
    res.json(project);
  } catch (e) {
    next(e);
  }
});

/** PATCH /api/admin/users/:userId/projects/:projectId — Cập nhật project của user. */
projectsForUser.patch("/:projectId", async (req, res, next) => {
  try {
    const targetUserId = targetUserIdFrom(req);
    await adminService.getUserById(targetUserId);
    const id = parseIdParam((req.params as { projectId: string }).projectId, "ID dự án");
    const body = projectPatchSchema.parse(req.body);
    if (Object.keys(body).length === 0) {
      throw new AppError(400, "Không có trường nào để cập nhật.", "EMPTY_PATCH");
    }
    const project = await projectService.updateProject(targetUserId, id, body);
    res.json(project);
  } catch (e) {
    if (e instanceof z.ZodError) {
      next(new AppError(400, e.issues[0]?.message ?? "Dữ liệu không hợp lệ.", "VALIDATION"));
      return;
    }
    next(e);
  }
});

/** DELETE /api/admin/users/:userId/projects/:projectId — Xóa project của user. Trả 204. */
projectsForUser.delete("/:projectId", async (req, res, next) => {
  try {
    const targetUserId = targetUserIdFrom(req);
    await adminService.getUserById(targetUserId);
    const id = parseIdParam((req.params as { projectId: string }).projectId, "ID dự án");
    await projectService.deleteProject(targetUserId, id);
    res.status(204).send();
  } catch (e) {
    next(e);
  }
});

const viewEnum = z.enum(["today", "upcoming", "overdue"]);

const createTaskSchema = z.object({
  projectId: z.string().min(1),
  parentTaskId: z.string().nullable().optional(),
  title: z.string().min(1).max(500),
  description: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  dueTime: z.string().nullable().optional(),
  priority: z.number().int().min(1).max(4),
});

const patchTaskSchema = z.object({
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

/**
 * Sub-router cho `/api/admin/users/:userId/tasks` — quản lý task của một user cụ thể.
 * Hỗ trợ: GET / (list + filter), POST / (create), GET /:taskId, PATCH /:taskId,
 * POST /:taskId/toggle-complete, DELETE /:taskId/tree, DELETE /:taskId.
 */
/**
 * Sub-router cho task của một user cụ thể: `GET|POST /api/admin/users/:userId/tasks`
 * và các thao tác trên task đơn/cây.
 * `mergeParams: true` để kế thừa `:userId` từ router cha.
 */
export const tasksForUser = Router({ mergeParams: true });

/**
 * GET /api/admin/users/:userId/tasks — Lấy danh sách task có phân trang của user.
 * Query params: `projectId`, `parentTaskId`, `view`, `q`, `page`, `limit`.
 */
tasksForUser.get("/", async (req, res, next) => {
  try {
    const targetUserId = targetUserIdFrom(req);
    await adminService.getUserById(targetUserId);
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

    const result = await taskService.listTasks(targetUserId, {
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
});

/** POST /api/admin/users/:userId/tasks — Tạo task mới cho user. Trả 201 + Task. */
tasksForUser.post("/", async (req, res, next) => {
  try {
    const targetUserId = targetUserIdFrom(req);
    await adminService.getUserById(targetUserId);
    const body = createTaskSchema.parse(req.body);
    const projectId = parseIdParam(body.projectId, "ID dự án");
    let parentTaskId: bigint | null | undefined;
    if (body.parentTaskId !== undefined && body.parentTaskId !== null) {
      parentTaskId = parseIdParam(body.parentTaskId, "ID công việc cha");
    } else if (body.parentTaskId === null) {
      parentTaskId = null;
    }
    const task = await taskService.createTask(targetUserId, {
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
});

/** GET /api/admin/users/:userId/tasks/:taskId — Lấy một task của user. */
tasksForUser.get("/:taskId", async (req, res, next) => {
  try {
    const targetUserId = targetUserIdFrom(req);
    await adminService.getUserById(targetUserId);
    const id = parseIdParam((req.params as { taskId: string }).taskId, "ID công việc");
    const task = await taskService.getTask(targetUserId, id);
    res.json(task);
  } catch (e) {
    next(e);
  }
});

/** PATCH /api/admin/users/:userId/tasks/:taskId — Cập nhật task của user. */
tasksForUser.patch("/:taskId", async (req, res, next) => {
  try {
    const targetUserId = targetUserIdFrom(req);
    await adminService.getUserById(targetUserId);
    const id = parseIdParam((req.params as { taskId: string }).taskId, "ID công việc");
    const body = patchTaskSchema.parse(req.body);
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
    const task = await taskService.updateTask(targetUserId, id, patch);
    res.json(task);
  } catch (e) {
    if (e instanceof z.ZodError) {
      next(new AppError(400, e.issues[0]?.message ?? "Dữ liệu không hợp lệ.", "VALIDATION"));
      return;
    }
    next(e);
  }
});

/** POST /api/admin/users/:userId/tasks/:taskId/toggle-complete — Toggle hoàn thành task. */
tasksForUser.post("/:taskId/toggle-complete", async (req, res, next) => {
  try {
    const targetUserId = targetUserIdFrom(req);
    await adminService.getUserById(targetUserId);
    const id = parseIdParam((req.params as { taskId: string }).taskId, "ID công việc");
    const task = await taskService.toggleTaskComplete(targetUserId, id);
    res.json(task);
  } catch (e) {
    next(e);
  }
});

/** DELETE /api/admin/users/:userId/tasks/:taskId/tree — Xóa task và toàn bộ cây sub-task. Trả 204. */
tasksForUser.delete("/:taskId/tree", async (req, res, next) => {
  try {
    const targetUserId = targetUserIdFrom(req);
    await adminService.getUserById(targetUserId);
    const id = parseIdParam((req.params as { taskId: string }).taskId, "ID công việc");
    await taskService.deleteTaskTree(targetUserId, id);
    res.status(204).send();
  } catch (e) {
    next(e);
  }
});

/** DELETE /api/admin/users/:userId/tasks/:taskId — Xóa task đơn. Trả 409 nếu còn sub-task, 204 khi thành công. */
tasksForUser.delete("/:taskId", async (req, res, next) => {
  try {
    const targetUserId = targetUserIdFrom(req);
    await adminService.getUserById(targetUserId);
    const id = parseIdParam((req.params as { taskId: string }).taskId, "ID công việc");
    await taskService.deleteTask(targetUserId, id);
    res.status(204).send();
  } catch (e) {
    next(e);
  }
});

/** Handler GET /api/admin/users/:userId: lấy thông tin đầy đủ của một user theo ID. */
/** GET /api/admin/users/:userId — Lấy thông tin một user theo ID. */
export async function getUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = parseIdParam(req.params.userId!, "ID người dùng");
    const user = await adminService.getUserById(id);
    res.json(user);
  } catch (e) {
    next(e);
  }
}
