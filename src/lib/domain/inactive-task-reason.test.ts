import { describe, expect, it } from "vitest";

import { deriveInactiveTaskReason } from "@/lib/domain/inactive-task-reason";

describe("inactive task reason", () => {
  const base = {
    employeeActive: true,
    cadence: "DAILY",
    scheduleDetail: null,
    description: "Task",
    hasPause: false,
  };

  it("uses the audit reason order", () => {
    expect(deriveInactiveTaskReason({ ...base, employeeActive: false })).toBe("EMPLOYEE_INACTIVE");
    expect(deriveInactiveTaskReason({ ...base, cadence: "WEEKLY", scheduleDetail: null })).toBe("NO_SCHEDULE_DETAIL");
    expect(deriveInactiveTaskReason({ ...base, cadence: null })).toBe("AS_PER_REQ_OR_BLANK");
    expect(deriveInactiveTaskReason({ ...base, description: "Task AS PER REQ" })).toBe("AS_PER_REQ_OR_BLANK");
    expect(deriveInactiveTaskReason({ ...base, hasPause: true })).toBe("PAUSED");
    expect(deriveInactiveTaskReason(base)).toBe("OTHER");
  });
});
