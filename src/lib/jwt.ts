import jwt from "jsonwebtoken";
import { loadEnv } from "@/config/env.js";

/** Ký JWT cho user, hạn sử dụng 7 ngày. `sub` chứa userId dạng chuỗi để an toàn với BigInt. */
export function signUserToken(userId: bigint): string {
  const { JWT_SECRET } = loadEnv();
  return jwt.sign({ sub: userId.toString() }, JWT_SECRET, { expiresIn: "7d" });
}

/**
 * Xác minh JWT và trả về userId.
 * Ném lỗi jsonwebtoken nếu token hết hạn hoặc chữ ký sai — middleware auth sẽ bắt.
 */
export function verifyUserToken(token: string): bigint {
  const { JWT_SECRET } = loadEnv();
  const decoded = jwt.verify(token, JWT_SECRET) as { sub: string };
  return BigInt(decoded.sub);
}
