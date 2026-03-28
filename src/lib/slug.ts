/**
 * Chuyển chuỗi thành slug ASCII dùng trong URL, hỗ trợ tiếng Việt (bỏ dấu).
 * Ví dụ: "Dự án chính" → "du-an-chinh".
 */
export function slugify(text: string): string {
  const s = text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || "project";
}

/**
 * Đảm bảo slug duy nhất trong tập `used` bằng cách thêm hậu tố số (-2, -3, …) nếu cần.
 * @param base - Slug cơ bản đã được slugify.
 * @param used - Tập slug đang dùng (của cùng user).
 */
export function uniqueProjectSlug(base: string, used: Set<string>): string {
  const normalized = base || "project";
  let candidate = normalized;
  let n = 2;
  while (used.has(candidate)) {
    candidate = `${normalized}-${n}`;
    n += 1;
  }
  return candidate;
}
