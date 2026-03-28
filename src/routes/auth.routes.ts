/**
 * Router cho `/api/auth` (public — không cần xác thực):
 * - GET  /availability  — kiểm tra email/username còn khả dụng.
 * - POST /register      — đăng ký tài khoản mới.
 * - POST /login         — đăng nhập, nhận JWT.
 */
import { Router } from "express";

import * as authController from "@/controllers/user/auth.controller.js";

const router = Router();

router.get("/availability", authController.availability);
router.post("/register", authController.register);
router.post("/login", authController.login);

export { router as authRouter };
