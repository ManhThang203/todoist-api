/**
 * Router cho `/api/projects` (yêu cầu xác thực JWT):
 * - GET    /              — danh sách project của user.
 * - POST   /              — tạo project mới.
 * - GET    /:projectId    — chi tiết một project.
 * - PATCH  /:projectId    — cập nhật project (name, color, sortOrder).
 * - DELETE /:projectId    — xóa project và cascade task.
 */
import { Router } from "express";

import * as projectsController from "@/controllers/user/projects.controller.js";
import { authRequired } from "@/middleware/auth.js";

const router = Router();
router.use(authRequired);

router.get("/", projectsController.list);
router.post("/", projectsController.create);
router.get("/:projectId", projectsController.getOne);
router.patch("/:projectId", projectsController.update);
router.delete("/:projectId", projectsController.remove);

export { router as projectsRouter };
