/** Mở rộng Express `Request` để thêm `userId` sau khi middleware `authRequired` xác thực JWT thành công. */
import type { Request } from "express";

declare global {
  namespace Express {
    interface Request {
      userId?: bigint;
    }
  }
}

export {};
