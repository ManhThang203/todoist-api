import cors from "cors";
import express from "express";
import helmet from "helmet";
import path from "path";

import { loadEnv } from "@/config/env.js";
import { errorHandler } from "@/middleware/error-handler.js";
import { adminRouter } from "@/routes/admin.routes.js";
import { authRouter } from "@/routes/auth.routes.js";
import { meRouter } from "@/routes/me.routes.js";
import { projectsRouter } from "@/routes/projects.routes.js";
import { tasksRouter } from "@/routes/tasks.routes.js";

/**
 * Khởi tạo và cấu hình ứng dụng Express:
 * - Helmet (bảo mật HTTP headers).
 * - CORS với danh sách origin từ `CORS_ORIGINS` env (cho phép tất cả nếu không set, tiện cho dev).
 * - JSON body parser.
 * - Static files `/uploads` phục vụ avatar.
 * - Health check `/health`.
 * - Mount các router domain: auth, admin, me, projects, tasks.
 * - Error handler tập trung ở cuối.
 */
export function createApp() {
  const app = express();
  const { CORS_ORIGINS } = loadEnv();
  const allowList = CORS_ORIGINS?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  app.use(helmet());
  app.use(
    cors({
      origin:
        allowList && allowList.length > 0
          ? (origin, cb) => {
              if (!origin || allowList.includes(origin)) {
                cb(null, true);
                return;
              }
              cb(null, false);
            }
          : true,
      credentials: true,
    })
  );
  app.use(express.json());

  app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/me", meRouter);
  app.use("/api/projects", projectsRouter);
  app.use("/api/tasks", tasksRouter);

  app.use(errorHandler);
  return app;
}
