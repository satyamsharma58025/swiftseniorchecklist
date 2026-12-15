import { afterEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  cronRunLog: { findFirst: vi.fn(), findMany: vi.fn() },
  dailyChecklistItem: { count: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
  dispatchLog: { groupBy: vi.fn(), findMany: vi.fn() },
  settings: { findUnique: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: db }));

import { dbDate } from "@/lib/dates";
import { loadDailyHealthInput } from "@/lib/health-queries";

afterEach(() => {
  vi.clearAllMocks();
});

describe("loadDailyHealthInput", () => {
  it("loads both dispatch slots with one grouped count query and one recipient query", async () => {
    db.cronRunLog.findFirst.mockResolvedValue(null);
    db.cronRunLog.findMany.mockResolvedValue([]);
    db.dailyChecklistItem.count.mockResolvedValue(0);
    db.dailyChecklistItem.findMany.mockResolvedValue([
      { taskMaster: { employeeId: "employee-1" } },
      { taskMaster: { employeeId: "employee-2" } },
    ]);
    db.dailyChecklistItem.findFirst.mockResolvedValue(null);
    db.settings.findUnique.mockResolvedValue(null);
    db.dispatchLog.groupBy.mockResolvedValue([
      { slot: "MORNING", status: "SENT", _count: { _all: 4 } },
      { slot: "MORNING", status: "FAILED", _count: { _all: 1 } },
      { slot: "EVENING", status: "SKIPPED_NO_PHONE", _count: { _all: 2 } },
    ]);
    db.dispatchLog.findMany.mockResolvedValue([
      { slot: "MORNING", employeeId: "employee-1" },
      { slot: "MORNING", employeeId: "employee-2" },
      { slot: "EVENING", employeeId: "employee-3" },
    ]);

    const result = await loadDailyHealthInput(dbDate("2026-10-03"));

    expect(result.dispatch).toEqual({
      MORNING: { expected: 2, sent: 4, failed: 1, failedPermanent: 0, skipped: 0 },
      EVENING: { expected: 2, sent: 0, failed: 0, failedPermanent: 0, skipped: 2 },
    });
    expect(db.dispatchLog.groupBy).toHaveBeenCalledOnce();
    expect(db.dispatchLog.findMany).toHaveBeenCalledOnce();
  });
});
