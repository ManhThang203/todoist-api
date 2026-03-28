/**
 * Router cho `/api/me` (yêu cầu xác thực JWT):
 * - GET   / — lấy profile user đang đăng nhập.
 * - PATCH / — cập nhật profile; hỗ trợ upload avatar qua multipart/form-data.
 */
import { Router } from "express";

import * as meController from "@/controllers/user/me.controller.js";
import { patchMeMultipart } from "@/lib/multer-avatar.js";
import { authRequired } from "@/middleware/auth.js";

const router = Router();

router.use(authRequired);

router.get("/", meController.getMe);
router.patch("/", patchMeMultipart, meController.patchMe);

export { router as meRouter };
