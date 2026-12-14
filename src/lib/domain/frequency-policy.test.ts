import { describe, expect, it } from "vitest";

import { applyFrequencyPolicy } from "@/lib/domain/frequency-policy";

describe("frequency policy", () => {
  it.each([
    ["DAILY", null],
    ["WEEKLY", "Friday"],
    ["MONTHLY", "1"],
    ["QUARTERLY", "1"],
    ["YEARLY", null],
    ["AS PER REQ", null],
    [null, null],
  ])("sets inactive task cadence to DAILY for stated %s / %s", (cadence, detail) => {
    expect(applyFrequencyPolicy({
      employeeName: "Any Employee",
      description: "Any task",
      statedCadence: cadence,
      statedScheduleDetail: detail,
    })).toEqual({
      cadence: "DAILY",
      scheduleDetail: null,
      defaulted: true,
      note: "defaulted to DAILY",
    });
  });

  it("uses DAILY for Sonu overrides too", () => {
    expect(applyFrequencyPolicy({
      employeeName: "Sonu Nishad",
      description: "Check first aid availability",
      statedCadence: "WEEKLY",
      statedScheduleDetail: "Monday",
    })).toMatchObject({ cadence: "DAILY", scheduleDetail: null, defaulted: true });
  });
});
