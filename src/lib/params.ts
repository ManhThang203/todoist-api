import { AppError } from "@/lib/errors.js";

/** Lấy giá trị đầu tiên nếu param là mảng; ném AppError 400 nếu rỗng. */
function paramToString(param: string | string[], label: string): string {
  const s = Array.isArray(param) ? param[0] : param;
  if (typeof s !== "string" || s.length === 0) {
    throw new AppError(400, `${label} không hợp lệ.`, "INVALID_ID");
  }
  return s;
}

/**
 * Parse tham số URL/query thành BigInt ID.
 * Ném AppError 400 với message tiếng Việt nếu giá trị thiếu hoặc không phải số nguyên hợp lệ.
 */
export function parseIdParam(param: string | string[], label: string): bigint {
  const s = paramToString(param, label);
  try {
    return BigInt(s);
  } catch {
    throw new AppError(400, `${label} không hợp lệ.`, "INVALID_ID");
  }
}
