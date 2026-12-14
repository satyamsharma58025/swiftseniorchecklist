import { describe, expect, it } from "vitest";

import {
  buildBulkActivationPlan,
  type BulkActivationTaskSnapshot,
} from "@/lib/services/bulk-activation-service";

function task(overrides: Partial<BulkActivationTaskSnapshot>): BulkActivationTaskSnapshot {
  return {
    id: "task-1",
    taskCode: "TASK-1",
    taskDescription: "Task",
    cadence: "DAILY",
    scheduleDetail: null,
    active: false,
    scheduleEffectiveFrom: null,
    startDate: null,
    endDate: null,
    updatedAt: new Date("2026-12-14T00:00:00.000Z"),
    employeeId: "employee-1",
    employeeName: "Employee",
    employeeActive: true,
    employeePhone: "9876543210",
    ...overrides,
  };
}

describe("bulk activation plan", () => {
  it("skips MANUAL- and inactive-employee tasks while making YEARLY tasks DAILY", () => {
    const plan = buildBulkActivationPlan([
      task({ id: "daily", taskCode: "TASK-DAILY" }),
      task({ id: "manual", taskCode: "MANUAL-1" }),
      task({ id: "inactive", employeeActive: false }),
      task({
        id: "yearly",
        taskCode: "TASK-YEARLY",
        cadence: "YEARLY",
        scheduleDetail: null,
      }),
    ]);

    expect(plan.activatable.map(({ task: current }) => current.id)).toEqual(["daily", "yearly"]);
    expect(plan.activatable.find(({ task }) => task.id === "yearly")?.policy).toMatchObject({
      cadence: "DAILY",
      scheduleDetail: null,
      defaulted: true,
    });
    expect(plan.skipped.map(({ skipReason }) => skipReason).sort()).toEqual([
      "EMPLOYEE_INACTIVE",
      "MANUAL_TASK",
    ]);
  });

  it("warns without skipping a task whose employee has no valid phone", () => {
    const plan = buildBulkActivationPlan([
      task({ employeePhone: "TBD - add phone number" }),
    ]);
    expect(plan.activatable).toHaveLength(1);
    expect(plan.activatable[0].phoneWarning).toBe(true);
  });
});
