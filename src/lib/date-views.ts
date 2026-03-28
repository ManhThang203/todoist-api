import { DateTime } from "luxon";

import type { Task as TaskRow } from "@/generated/prisma/client.ts";
import { formatDateOnly, formatTimeOnly, parseIsoDate } from "@/lib/serialize.js";

export type TaskViewFilter = "today" | "upcoming" | "overdue";

/**
 * Trả về ngày hiện tại theo timezone của user dưới dạng `YYYY-MM-DD`.
 * Dùng để so sánh dueDate mà không bị lệch múi giờ.
 * @param timezone - IANA timezone string (vd. "Asia/Ho_Chi_Minh").
 * @param instant  - Thời điểm tham chiếu, mặc định là `new Date()`.
 */
export function userLocalDateString(timezone: string, instant: Date = new Date()): string {
  return DateTime.fromJSDate(instant, { zone: "utc" }).setZone(timezone).toISODate()!;
}

/**
 * Tạo điều kiện Prisma `where` cho dueDate tương ứng với từng view filter:
 * - `today`    — dueDate đúng ngày hôm nay theo timezone user.
 * - `upcoming` — dueDate từ ngày mai đến 7 ngày tới.
 * - `overdue`  — dueDate trước hôm nay (xử lý chi tiết hơn ở `isTaskOverdueForUser`).
 */
export function viewDateRange(
  view: TaskViewFilter,
  timezone: string,
  instant: Date = new Date()
): { completedAt: null; dueDate?: object } {
  const todayStr = userLocalDateString(timezone, instant);
  const today = DateTime.fromISO(todayStr, { zone: timezone });

  if (view === "today") {
    return {
      completedAt: null,
      dueDate: { equals: parseIsoDate(todayStr) },
    };
  }

  if (view === "overdue") {
    return {
      completedAt: null,
      dueDate: { lt: parseIsoDate(todayStr) },
    };
  }

  const tomorrow = today.plus({ days: 1 });
  const end = today.plus({ days: 7 });
  return {
    completedAt: null,
    dueDate: {
      gte: parseIsoDate(tomorrow.toISODate()!),
      lte: parseIsoDate(end.toISODate()!),
    },
  };
}

/**
 * Kiểm tra task có thực sự overdue không, đồng bộ với logic FE `isTaskOverdue`:
 * - Task chưa hoàn thành, có dueDate.
 * - Nếu không có dueTime: overdue khi dueDate < hôm nay theo timezone user.
 * - Nếu có dueTime: overdue khi datetime đầy đủ (tính theo timezone user) đã qua thời điểm hiện tại.
 */
export function isTaskOverdueForUser(task: TaskRow, timezone: string, instant: Date = new Date()): boolean {
  if (task.completedAt) return false;
  if (!task.dueDate) return false;
  const dueDateStr = formatDateOnly(task.dueDate);
  if (!dueDateStr) return false;
  const todayStr = userLocalDateString(timezone, instant);
  if (!task.dueTime) {
    return dueDateStr < todayStr;
  }
  const dueTimeStr = formatTimeOnly(task.dueTime);
  if (!dueTimeStr) return dueDateStr < todayStr;
  const [y, mo, d] = dueDateStr.split("-").map(Number);
  const [hh, mm] = dueTimeStr.split(":").map(Number);
  const due = DateTime.fromObject({ year: y, month: mo, day: d, hour: hh, minute: mm }, { zone: timezone });
  if (!due.isValid) return dueDateStr < todayStr;
  return DateTime.fromJSDate(instant) > due;
}
