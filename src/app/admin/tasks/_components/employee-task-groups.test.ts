import { describe, expect, it } from "vitest";

import {
  groupTasksByEmployee,
  shouldKeepEmptyEmployeeCard,
  type TaskManagementEmployee,
  type TaskManagementTask,
} from "./employee-task-groups";

const task = (overrides: Partial<TaskManagementTask> = {}): TaskManagementTask => ({
  id: "task-1",
  taskCode: "TSK-000001",
  employeeId: "employee-1",
  employeeName: "Asha",
  employeeActive: true,
  assignedEmployeeId: "employee-1",
  assignedEmployeeName: "Asha",
  assignedEmployeeActive: true,
  nextAssignedEmployeeName: null,
  nextAssignedDate: null,
  taskDescription: "Inspect the production line",
  cadence: "DAILY",
  scheduleDetail: null,
  priority: "HIGH",
  escalationThreshold: 2,
  startDate: null,
  endDate: null,
  category: null,
  notes: null,
  active: true,
  updatedAt: "2026-01-01T00:00:00.000Z",
  hasPause: false,
  oneOff: false,
  ...overrides,
});

describe("groupTasksByEmployee", () => {
  it("keeps active employees without tasks and groups reassignments under their effective assignee", () => {
    const groups = groupTasksByEmployee(
      [
        { id: "employee-1", name: "Asha", active: true, designation: "Operator", department: "Plant" },
        { id: "employee-2", name: "Bina", active: true, designation: "Operator", department: "Plant" },
      ],
      [task({
        assignedEmployeeId: "employee-2",
        assignedEmployeeName: "Bina",
        employeeName: "Asha",
      })],
    );

    expect(groups.map((group) => [group.employee.name, group.tasks.length])).toEqual([
      ["Asha", 0],
      ["Bina", 1],
    ]);
  });

  it("retains inactive employees only when they still own tasks", () => {
    const groups = groupTasksByEmployee(
      [
        { id: "employee-1", name: "Archived", active: false, designation: "Operator", department: "Plant" },
        { id: "employee-2", name: "Active", active: true, designation: "Operator", department: "Plant" },
      ],
      [task({
        assignedEmployeeId: "employee-1",
        assignedEmployeeName: "Archived",
        assignedEmployeeActive: false,
      })],
    );

    expect(groups.map((group) => group.employee.name)).toEqual(["Active", "Archived"]);
  });
});

describe("shouldKeepEmptyEmployeeCard", () => {
  const deepak: TaskManagementEmployee = {
    id: "employee-deepak",
    name: "Deepak Sharma",
    active: true,
    designation: "Employee",
    department: "Operations",
  };

  it("keeps a matching active employee visible so a task can be added", () => {
    expect(shouldKeepEmptyEmployeeCard(deepak, "deepak", false)).toBe(true);
    expect(shouldKeepEmptyEmployeeCard(deepak, "sharma", false)).toBe(true);
  });

  it("does not keep unmatched or archived empty employee cards in a filtered view", () => {
    expect(shouldKeepEmptyEmployeeCard(deepak, "not found", false)).toBe(false);
    expect(shouldKeepEmptyEmployeeCard({ ...deepak, active: false }, "deepak", false)).toBe(false);
  });
});
