import { describe, expect, it } from "vitest";

import type { Task as TaskRow } from "@/generated/prisma/client.js";
import { isTaskOverdueForUser } from "@/lib/date-views.js";

function task(p: Partial<TaskRow> & Pick<TaskRow, "dueDate" | "dueTime" | "completedAt">): TaskRow {
  return p as TaskRow;
}

describe("isTaskOverdueForUser", () => {
  const tz = "Asia/Ho_Chi_Minh";

  it("ngày không có giờ: quá hạn khi dueDate < hôm nay", () => {
    const now = new Date("2025-03-27T12:00:00+07:00");
    const t = task({
      completedAt: null,
      dueDate: new Date("2025-03-26T00:00:00.000Z"),
      dueTime: null,
    });
    expect(isTaskOverdueForUser(t, tz, now)).toBe(true);
  });

  it("cùng ngày không giờ: không overdue", () => {
    const now = new Date("2025-03-27T12:00:00+07:00");
    const t = task({
      completedAt: null,
      dueDate: new Date("2025-03-27T00:00:00.000Z"),
      dueTime: null,
    });
    expect(isTaskOverdueForUser(t, tz, now)).toBe(false);
  });

  it("cùng ngày có giờ: overdue khi đã qua deadline", () => {
    const now = new Date("2025-03-27T15:00:00+07:00");
    const t = task({
      completedAt: null,
      dueDate: new Date("2025-03-27T00:00:00.000Z"),
      dueTime: new Date(Date.UTC(1970, 0, 1, 8, 0, 0)),
    });
    expect(isTaskOverdueForUser(t, tz, now)).toBe(true);
  });

  it("cùng ngày có giờ: chưa overdue trước deadline", () => {
    const now = new Date("2025-03-27T07:00:00+07:00");
    const t = task({
      completedAt: null,
      dueDate: new Date("2025-03-27T00:00:00.000Z"),
      dueTime: new Date(Date.UTC(1970, 0, 1, 8, 0, 0)),
    });
    expect(isTaskOverdueForUser(t, tz, now)).toBe(false);
  });
});
