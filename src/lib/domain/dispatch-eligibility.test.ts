import { describe, expect, it } from "vitest";

import { evaluateDispatchEligibility } from "@/lib/domain/dispatch-eligibility";

const daily = {
  id: "task-1",
  active: true,
  cadence: "DAILY" as const,
  scheduleDetail: null,
  startDate: null,
  endDate: null,
  scheduleEffectiveFrom: null,
};

describe("dispatch eligibility", () => {
  it("returns the first blocking reason", () => {
    expect(evaluateDispatchEligibility({
      employeeActive: false,
      phone: null,
      tasks: [daily],
      targetDate: "2026-10-03",
      whatsappConfigured: false,
      dispatchClaimExists: true,
    })).toMatchObject({ ready: false, reason: "EMPLOYEE_INACTIVE", dueTaskCount: 1 });

    expect(evaluateDispatchEligibility({
      employeeActive: true,
      phone: "9876543210",
      tasks: [daily],
      targetDate: "2026-10-03",
      holidayKeys: ["2026-10-03"],
      whatsappConfigured: true,
      dispatchClaimExists: false,
    })).toMatchObject({ ready: false, reason: "NO_DUE_TASK", dueTaskCount: 0 });

    expect(evaluateDispatchEligibility({
      employeeActive: true,
      phone: "9876543210",
      tasks: [daily],
      targetDate: "2026-10-03",
      whatsappConfigured: true,
      dispatchClaimExists: false,
    })).toEqual({ ready: true, reason: "READY", dueTaskCount: 1 });
  });

  it("honors pauses and schedule-effective dates", () => {
    expect(evaluateDispatchEligibility({
      employeeActive: true,
      phone: "9876543210",
      tasks: [{ ...daily, pauses: [{ startDate: "2026-10-03", endDate: "2026-10-03" }] }],
      targetDate: "2026-10-03",
      whatsappConfigured: true,
      dispatchClaimExists: false,
    }).reason).toBe("NO_DUE_TASK");

    expect(evaluateDispatchEligibility({
      employeeActive: true,
      phone: "9876543210",
      tasks: [{ ...daily, scheduleEffectiveFrom: "2026-10-04" }],
      targetDate: "2026-10-03",
      whatsappConfigured: true,
      dispatchClaimExists: false,
    }).reason).toBe("NO_DUE_TASK");
  });
});
