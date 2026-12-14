import { describe, expect, it } from "vitest";

import { applyFrequencyPolicy } from "@/lib/domain/frequency-policy";

describe("frequency policy", () => {
  it("retains valid stated schedules", () => {
    expect(applyFrequencyPolicy({
      employeeName: "Employee",
      description: "Task",
      statedCadence: "WEEKLY",
      statedScheduleDetail: "Friday",
    })).toEqual({
      cadence: "WEEKLY",
      scheduleDetail: "Friday",
      defaulted: false,
      note: "stated schedule retained",
    });
  });

  it("defaults missing schedule details deterministically", () => {
    expect(applyFrequencyPolicy({
      employeeName: "Employee",
      description: "Task",
      statedCadence: "WEEKLY",
      statedScheduleDetail: null,
    }).scheduleDetail).toBe("Monday");
    expect(applyFrequencyPolicy({
      employeeName: "Employee",
      description: "Task",
      statedCadence: "MONTHLY",
      statedScheduleDetail: null,
    }).scheduleDetail).toBe("1");
    expect(applyFrequencyPolicy({
      employeeName: "Employee",
      description: "Task",
      statedCadence: "QUARTERLY",
      statedScheduleDetail: null,
    }).scheduleDetail).toBe("1");
  });

  it("flags yearly tasks without dates", () => {
    expect(applyFrequencyPolicy({
      employeeName: "Employee",
      description: "Task",
      statedCadence: "YEARLY",
      statedScheduleDetail: null,
    })).toMatchObject({ cadence: "NEEDS_DATE", scheduleDetail: null, defaulted: false, note: "NEEDS_DATE" });
  });

  it("defaults AS PER REQ and blank cadence to Saturday", () => {
    expect(applyFrequencyPolicy({
      employeeName: "Employee",
      description: "Task",
      statedCadence: "AS PER REQ",
      statedScheduleDetail: null,
    })).toMatchObject({ cadence: "WEEKLY", scheduleDetail: "Saturday", defaulted: true });
    expect(applyFrequencyPolicy({
      employeeName: "Employee",
      description: "Task",
      statedCadence: null,
      statedScheduleDetail: null,
    })).toMatchObject({ cadence: "WEEKLY", scheduleDetail: "Saturday", defaulted: true });
  });

  it("applies Sonu overrides", () => {
    expect(applyFrequencyPolicy({
      employeeName: "Sonu Nishad",
      description: "Check first aid availability",
      statedCadence: null,
      statedScheduleDetail: null,
    })).toMatchObject({ cadence: "WEEKLY", scheduleDetail: "Monday", defaulted: true });
    expect(applyFrequencyPolicy({
      employeeName: "Sonu Nishad",
      description: "Arrange out side manpower if required",
      statedCadence: null,
      statedScheduleDetail: null,
    })).toMatchObject({ cadence: "DAILY", scheduleDetail: null, defaulted: true });
    expect(applyFrequencyPolicy({
      employeeName: "Sonu Nishad",
      description: "Take injured worker to doctor",
      statedCadence: null,
      statedScheduleDetail: null,
    })).toMatchObject({ cadence: "WEEKLY", scheduleDetail: "Saturday", defaulted: true });
  });
});
