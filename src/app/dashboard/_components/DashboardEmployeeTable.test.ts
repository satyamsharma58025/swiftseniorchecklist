import { describe, expect, it } from "vitest";

import {
  selectDashboardEmployees,
  type DashboardEmployee,
} from "./DashboardEmployeeTable";

const employees: DashboardEmployee[] = [
  {
    id: "1",
    name: "Asha",
    designation: "Supervisor",
    total: 10,
    done: 10,
    pending: 0,
    notDone: 0,
    escalated: 0,
    progress: 100,
  },
  {
    id: "2",
    name: "Ravi",
    designation: "HR",
    total: 10,
    done: 5,
    pending: 4,
    notDone: 1,
    escalated: 1,
    progress: 50,
  },
  {
    id: "3",
    name: "Om",
    designation: "Shift Incharge",
    total: 8,
    done: 2,
    pending: 6,
    notDone: 0,
    escalated: 0,
    progress: 25,
  },
];

describe("dashboard employee selection", () => {
  it("filters by name or designation", () => {
    expect(selectDashboardEmployees(employees, { query: "shift" }).map(({ name }) => name)).toEqual(["Om"]);
  });

  it("filters attention and completion states", () => {
    expect(selectDashboardEmployees(employees, { status: "NEEDS_ATTENTION" }).map(({ name }) => name)).toEqual(["Ravi"]);
    expect(selectDashboardEmployees(employees, { status: "COMPLETE" }).map(({ name }) => name)).toEqual(["Asha"]);
  });

  it("sorts attention first and progress lowest first", () => {
    expect(selectDashboardEmployees(employees, { sort: "NEEDS_ATTENTION" }).map(({ name }) => name)).toEqual(["Ravi", "Om", "Asha"]);
    expect(selectDashboardEmployees(employees, { sort: "PROGRESS" }).map(({ name }) => name)).toEqual(["Om", "Ravi", "Asha"]);
  });
});
