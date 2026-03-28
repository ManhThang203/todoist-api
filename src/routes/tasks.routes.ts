/**
 * Router cho `/api/tasks` (yêu cầu xác thực JWT):
 * - GET    /                      — danh sách task (filter: projectId, view, q, phân trang).
 * - POST   /                      — tạo task mới.
 * - GET    /:taskId               — chi tiết một task.
 * - PATCH  /:taskId               — cập nhật task (partial update).
 * - POST   /:taskId/toggle-complete — toggle trạng thái hoàn thành.
 * - DELETE /:taskId/tree          — xóa task và toàn bộ cây sub-task.
 * - DELETE /:taskId               — xóa task đơn lẻ (409 nếu còn sub-task).
 */
import { Router } from "express";

import * as tasksController from "@/controllers/user/tasks.controller.js";
import { authRequired } from "@/middleware/auth.js";

const router = Router();
router.use(authRequired);

router.get("/", tasksController.list);
router.post("/", tasksController.create);
router.get("/:taskId", tasksController.getOne);
router.patch("/:taskId", tasksController.update);
router.post("/:taskId/toggle-complete", tasksController.toggleComplete);
router.delete("/:taskId/tree", tasksController.removeTree);
router.delete("/:taskId", tasksController.remove);

export { router as tasksRouter };
