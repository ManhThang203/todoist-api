import fs from "fs/promises";
import path from "path";

const cwd = process.cwd();

/**
 * Chuyển đường dẫn public (vd. `/uploads/avatars/123.jpg`) thành đường dẫn tuyệt đối trên disk.
 * Ném Error nếu path không bắt đầu bằng `/uploads/` để tránh path traversal.
 */
export function publicPathToAbsolute(publicPath: string): string {
  if (!publicPath.startsWith("/uploads/")) {
    throw new Error("Invalid upload path");
  }
  return path.join(cwd, ...publicPath.split("/").filter(Boolean));
}

/**
 * Xóa file avatar cũ trên disk theo đường dẫn public.
 * Bỏ qua nếu path null/undefined hoặc file không tồn tại (ENOENT) — tránh lỗi khi avatar đã bị xóa ngoài.
 */
export async function deleteUploadByPublicPath(publicPath: string | null | undefined): Promise<void> {
  if (!publicPath?.startsWith("/uploads/")) return;
  const abs = publicPathToAbsolute(publicPath);
  try {
    await fs.unlink(abs);
  } catch (e: unknown) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") throw e;
  }
}
