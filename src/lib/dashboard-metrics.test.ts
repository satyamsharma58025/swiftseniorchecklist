import { describe, expect, it } from "vitest";

import { buildDashboardMetrics } from "@/lib/dashboard-metrics";

describe("buildDashboardMetrics", () => {
  it("aggregates checklist records in one pass and ignores employees without tasks", () => {
    const employees = [
      { id: "e1", name: "Asha", designation: "Lead" },
      { id: "e2", name: "Ravi", designation: "Operator" },
      { id: "e3", name: "No tasks", designation: "Operator" },
    ];
    const items = [
      {
        employeeName: "Asha",
        taskDescription: "Inspect line",
        supervisorName: "Mohan",
        status: "DONE" as const,
        escalated: false,
        updatedAt: new Date("2026-10-03T08:00:00.000Z"),
      },
      {
        employeeName: "Asha",
        taskDescription: "Record output",
        supervisorName: "Mohan",
        status: "NOT_DONE" as const,
        escalated: true,
        updatedAt: new Date("2026-10-03T09:00:00.000Z"),
      },
      {
        employeeName: "Ravi",
        taskDescription: "Check stock",
        supervisorName: "Asha",
        status: "PENDING" as const,
        escalated: false,
        updatedAt: new Date("2026-10-03T07:00:00.000Z"),
      },
    ];

    expect(buildDashboardMetrics(employees, items)).toEqual({
      employeeStats: [
        { id: "e1", name: "Asha", designation: "Lead", total: 2, done: 1, pending: 0, notDone: 1, escalated: 1, progress: 50 },
        { id: "e2", name: "Ravi", designation: "Operator", total: 1, done: 0, pending: 1, notDone: 0, escalated: 0, progress: 0 },
      ],
      totals: { total: 3, done: 1, pending: 1, notDone: 1, escalated: 1 },
      escalatedTasks: [items[1]],
      latestUpdatedAt: new Date("2026-10-03T09:00:00.000Z").getTime(),
    });
  });
});
