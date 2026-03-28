import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().default(3001),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16),
  /** Comma-separated allowed origins. If empty, any origin is allowed (dev-friendly). */
  CORS_ORIGINS: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

/**
 * Đọc và validate biến môi trường một lần rồi cache lại.
 * Ném lỗi Zod ngay khi khởi động nếu thiếu biến bắt buộc (DATABASE_URL, JWT_SECRET).
 */
export function loadEnv(): Env {
  if (cached) return cached;
  cached = schema.parse(process.env);
  return cached;
}
