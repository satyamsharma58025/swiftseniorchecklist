import { describe, expect, it, vi } from "vitest";

import { cadenceMatches, checklistCode, colorFor, formatSummaryEntries, reserveNextQueueCode, reserveNextQueueCodes, validateScheduleDetail } from "@/lib/cadence";
import { dbDate } from "@/lib/dates";

describe("colorFor", () => {
  it("marks EOD cutoff items as red even when still pending", () => {
    expect(colorFor({ status: "PENDING", eodCutoffPassed: true })).toBe("RED");
    expect(colorFor({ status: "NOT_DONE", eodCutoffPassed: true })).toBe("RED");
  });

  it("keeps escalated items grey regardless of reminder state", () => {
    expect(colorFor({ status: "PENDING", escalated: true, reminderCount: 2 })).toBe("GREY");
  });
});

describe("formatSummaryEntries", () => {
  it("caps long lists and appends overflow count", () => {
    const result = formatSummaryEntries([
      { employeeName: "A", taskDescription: "One" },
      { employeeName: "B", taskDescription: "Two" },
      { employeeName: "C", taskDescription: "Three" },
      { employeeName: "D", taskDescription: "Four" },
    ]);

    expect(result).toContain("+1 more");
    expect(result.split("\n")).toHaveLength(4);
  });
});

describe("reserveNextQueueCode", () => {
  it("locks the queue and reserves the next sequence value atomically", async () => {
    const execute = vi.fn().mockResolvedValue(undefined);
    const upsert = vi.fn().mockResolvedValue({ id: "seq_1", nextValue: 3 });
    const update = vi.fn().mockResolvedValue({ id: "seq_1", nextValue: 4 });

    const result = await reserveNextQueueCode(
      {
        $executeRaw: execute,
        queueCodeSequence: { upsert, update },
      } as {
        $executeRaw: (strings: TemplateStringsArray, ...values: unknown[]) => Promise<unknown>;
        queueCodeSequence: {
          upsert: (args: { where: { date: Date }; update: Record<string, unknown>; create: { date: Date; nextValue: number } }) => Promise<{ id: string; nextValue: number }>;
          update: (args: { where: { id: string }; data: { nextValue: number } }) => Promise<unknown>;
        };
      },
      "2026-09-18",
    );

    expect(execute).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledWith({
      where: { date: dbDate("2026-09-18") },
      update: {},
      create: { date: dbDate("2026-09-18"), nextValue: 1 },
    });
    expect(update).toHaveBeenCalledWith({
      where: { id: "seq_1" },
      data: { nextValue: 4 },
    });
    expect(result).toBe("Q-20260918-0003");
  });
});

describe("reserveNextQueueCodes", () => {
  it("reserves a contiguous range under one date lock", async () => {
    const execute = vi.fn().mockResolvedValue(undefined);
    const upsert = vi.fn().mockResolvedValue({ id: "seq_1", nextValue: 3 });
    const update = vi.fn().mockResolvedValue({ id: "seq_1", nextValue: 6 });
    const tx = {
      $executeRaw: execute,
      queueCodeSequence: { upsert, update },
    } as {
      $executeRaw: (strings: TemplateStringsArray, ...values: unknown[]) => Promise<unknown>;
      queueCodeSequence: {
        upsert: (args: { where: { date: Date }; update: Record<string, unknown>; create: { date: Date; nextValue: number } }) => Promise<{ id: string; nextValue: number }>;
        update: (args: { where: { id: string }; data: { nextValue: number } }) => Promise<unknown>;
      };
    };

    await expect(reserveNextQueueCodes(tx, "2026-09-18", 3)).resolves.toEqual([
      "Q-20260918-0003",
      "Q-20260918-0004",
      "Q-20260918-0005",
    ]);

    expect(execute).toHaveBeenCalledOnce();
    expect(upsert).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledWith({ where: { id: "seq_1" }, data: { nextValue: 6 } });
  });

  it("does not touch the sequence for an empty reservation", async () => {
    const upsert = vi.fn();
    const tx = {
      queueCodeSequence: { upsert, update: vi.fn() },
    } as Parameters<typeof reserveNextQueueCodes>[0];

    await expect(reserveNextQueueCodes(tx, "2026-09-18", 0)).resolves.toEqual([]);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("rejects invalid reservation counts", async () => {
    const tx = {
      queueCodeSequence: { upsert: vi.fn(), update: vi.fn() },
    } as Parameters<typeof reserveNextQueueCodes>[0];

    await expect(reserveNextQueueCodes(tx, "2026-09-18", -1)).rejects.toThrow("non-negative integer");
    await expect(reserveNextQueueCodes(tx, "2026-09-18", 1.5)).rejects.toThrow("non-negative integer");
  });
});

describe("checklistCode", () => {
  it("keeps task-code suffixes unique across different tasks on the same date", () => {
    expect(checklistCode("ABC-123", "2026-09-18")).not.toBe(checklistCode("XYZ-123", "2026-09-18"));
    expect(checklistCode("ABC-123", "2026-09-18")).toBe("CL-20260918-ABC123");
    expect(checklistCode("XYZ-123", "2026-09-18")).toBe("CL-20260918-XYZ123");
  });

  it("uses a stable fallback suffix when a task code has no alphanumeric characters", () => {
    expect(checklistCode("!!!", "2026-09-18")).toBe("CL-20260918-00000000");
  });
});

describe("daily cadence", () => {
  it("keeps daily tasks active on Sunday instead of excluding them", () => {
    expect(cadenceMatches({ cadence: "DAILY", scheduleDetail: "Every day" }, dbDate("2026-09-20"))).toMatchObject({ matches: true });
  });
});

describe("yearly biannual cadence", () => {
  it("accepts and matches DD-Mon / DD-Mon values", () => {
    expect(validateScheduleDetail("YEARLY", "15-Aug / 15-Feb")).toMatchObject({ valid: true });
    expect(cadenceMatches({ cadence: "YEARLY", scheduleDetail: "15-Aug / 15-Feb" }, dbDate("2026-08-15"))).toMatchObject({ matches: true });
    expect(cadenceMatches({ cadence: "YEARLY", scheduleDetail: "15-Aug / 15-Feb" }, dbDate("2026-02-15"))).toMatchObject({ matches: true });
  });
});

describe("cadence storage and due-date characterization", () => {
  it.each([
    ["DAILY", null, "2026-10-07", true],
    ["WEEKLY", "Monday", "2026-10-12", true],
    ["WEEKLY", "Monday", "2026-10-13", false],
    ["MONTHLY", "31", "2027-02-28", true],
    ["MONTHLY", "31", "2027-02-27", false],
    ["QUARTERLY", "10", "2026-12-10", true],
    ["QUARTERLY", "10", "2026-10-10", false],
    ["YEARLY", "15-Aug / 15-Feb", "2026-08-15", true],
    ["YEARLY", "15-Aug / 15-Feb", "2026-07-15", false],
    ["YEARLY", "29-Feb", "2024-02-29", true],
    ["YEARLY", "29-Feb", "2025-02-28", true],
  ] as const)("matches %s schedule %s on %s => %s", (cadence, scheduleDetail, date, matches) => {
    expect(cadenceMatches({ cadence, scheduleDetail }, dbDate(date)).matches).toBe(matches);
  });

  it("uses the persisted weekday, day number and day-month formats", () => {
    expect(validateScheduleDetail("WEEKLY", "Thursday").valid).toBe(true);
    expect(validateScheduleDetail("MONTHLY", "31").valid).toBe(true);
    expect(validateScheduleDetail("QUARTERLY", "15").valid).toBe(true);
    expect(validateScheduleDetail("YEARLY", "15-Aug / 15-Feb").valid).toBe(true);
    expect(validateScheduleDetail("WEEKLY", "Monday/Thursday").valid).toBe(false);
  });
});
