import { afterEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  dailyChecklistItem: { groupBy: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/cron", () => ({
  runCronJob: async (
    _request: Request,
    _jobName: string,
    _date: string | null,
    runner: (date: Date) => Promise<Response>,
  ) => runner(new Date("2026-10-03T00:00:00.000Z")),
}));

import { GET } from "./route";

afterEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/cron/overall-summary", () => {
  it("aggregates checklist totals with a single grouped query", async () => {
    db.dailyChecklistItem.groupBy.mockResolvedValue([
      { status: "DONE", escalated: false, _count: { _all: 4 } },
      { status: "PENDING", escalated: false, _count: { _all: 2 } },
      { status: "NOT_DONE", escalated: false, _count: { _all: 1 } },
      { status: "NOT_DONE", escalated: true, _count: { _all: 3 } },
    ]);

    const response = await GET(new Request("http://localhost/api/cron/overall-summary"));

    expect(await response.json()).toEqual({
      runDate: "2026-10-03",
      summary: { total: 10, pending: 2, done: 4, notDone: 4, escalated: 3 },
    });
    expect(db.dailyChecklistItem.groupBy).toHaveBeenCalledOnce();
    expect(db.dailyChecklistItem.groupBy).toHaveBeenCalledWith({
      by: ["status", "escalated"],
      where: { date: new Date("2026-10-03T00:00:00.000Z") },
      _count: { _all: true },
    });
  });
});
