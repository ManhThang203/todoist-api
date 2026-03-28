import type { NextFunction, Request, Response } from "express";
import { z } from "zod";

import { AppError } from "@/lib/errors.js";
import { parseIdParam } from "@/lib/params.js";
import * as projectService from "@/services/project.service.js";

/** GET /api/projects — Lấy toàn bộ project của user, trả `{ data: Project[] }`. */
/** Handler GET /api/projects: trả danh sách project của user, sắp xếp theo sortOrder. */
export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await projectService.listProjects(req.userId!);
    res.json({ data });
  } catch (e) {
    next(e);
  }
}

const createSchema = z.object({
  name: z.string().min(1).max(255),
  color: z.string().min(1).max(32),
});

/** POST /api/projects — Tạo project mới. Validate body, trả 201 + Project. */
/** Handler POST /api/projects: tạo project mới cho user, trả 201 + project đã tạo. */
export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = createSchema.parse(req.body);
    const project = await projectService.createProject(req.userId!, body);
    res.status(201).json(project);
  } catch (e) {
    if (e instanceof z.ZodError) {
      next(new AppError(400, e.issues[0]?.message ?? "Dữ liệu không hợp lệ.", "VALIDATION"));
      return;
    }
    next(e);
  }
}

/** GET /api/projects/:projectId — Lấy một project theo ID. */
/** Handler GET /api/projects/:projectId: lấy thông tin một project theo ID, kiểm tra quyền sở hữu. */
export async function getOne(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = parseIdParam(req.params.projectId!, "ID dự án");
    const project = await projectService.getProject(req.userId!, id);
    res.json(project);
  } catch (e) {
    next(e);
  }
}

const patchSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  color: z.string().min(1).max(32).optional(),
  sortOrder: z.number().int().optional(),
});

/** PATCH /api/projects/:projectId — Cập nhật project. Trả 400 nếu body rỗng. */
/** Handler PATCH /api/projects/:projectId: cập nhật name, color hoặc sortOrder của project. */
export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = parseIdParam(req.params.projectId!, "ID dự án");
    const body = patchSchema.parse(req.body);
    if (Object.keys(body).length === 0) {
      throw new AppError(400, "Không có trường nào để cập nhật.", "EMPTY_PATCH");
    }
    const project = await projectService.updateProject(req.userId!, id, body);
    res.json(project);
  } catch (e) {
    if (e instanceof z.ZodError) {
      next(new AppError(400, e.issues[0]?.message ?? "Dữ liệu không hợp lệ.", "VALIDATION"));
      return;
    }
    next(e);
  }
}

/** DELETE /api/projects/:projectId — Xóa project. Trả 204 No Content khi thành công. */
/** Handler DELETE /api/projects/:projectId: xóa project và cascade các task liên quan, trả 204. */
export async function remove(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = parseIdParam(req.params.projectId!, "ID dự án");
    await projectService.deleteProject(req.userId!, id);
    res.status(204).send();
  } catch (e) {
    next(e);
  }
}
