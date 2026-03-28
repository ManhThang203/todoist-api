/**
 * Router cho `/api/admin` (yêu cầu xác thực JWT + quyền ADMIN):
 * - GET  /users                          — danh sách user có phân trang và tìm kiếm.
 * - GET  /users/:userId                  — chi tiết một user.
 * - *    /users/:userId/projects         — CRUD project của user đó (sub-router).
 * - *    /users/:userId/tasks            — CRUD task của user đó (sub-router).
 */
import { Router } from "express";

import * as adminController from "@/controllers/admin/admin.controller.js";
import { authRequired } from "@/middleware/auth.js";
import { adminRequired } from "@/middleware/admin.js";

const router = Router();
router.use(authRequired);
router.use(adminRequired);

router.get("/users", adminController.listUsers);
router.use("/users/:userId/projects", adminController.projectsForUser);
router.use("/users/:userId/tasks", adminController.tasksForUser);
router.get("/users/:userId", adminController.getUser);

export { router as adminRouter };
