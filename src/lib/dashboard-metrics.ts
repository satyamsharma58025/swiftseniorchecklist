export type DashboardEmployeeRecord = {
  id: string;
  name: string;
  designation: string;
};

export type DashboardChecklistRecord = {
  employeeName: string;
  taskDescription: string;
  supervisorName: string;
  status: "DONE" | "PENDING" | "NOT_DONE";
  escalated: boolean;
  updatedAt: Date;
};

export type DashboardEmployeeMetric = DashboardEmployeeRecord & {
  total: number;
  done: number;
  pending: number;
  notDone: number;
  escalated: number;
  progress: number;
};

export type DashboardMetrics = {
  employeeStats: DashboardEmployeeMetric[];
  totals: {
    total: number;
    done: number;
    pending: number;
    notDone: number;
    escalated: number;
  };
  escalatedTasks: DashboardChecklistRecord[];
  latestUpdatedAt: number;
};

type EmployeeCounts = Omit<DashboardEmployeeMetric, keyof DashboardEmployeeRecord | "progress">;

export function buildDashboardMetrics(
  employees: DashboardEmployeeRecord[],
  items: DashboardChecklistRecord[],
): DashboardMetrics {
  const countsByEmployeeName = new Map<string, EmployeeCounts>();
  for (const employee of employees) {
    if (!countsByEmployeeName.has(employee.name)) {
      countsByEmployeeName.set(employee.name, { total: 0, done: 0, pending: 0, notDone: 0, escalated: 0 });
    }
  }

  const totals = { total: 0, done: 0, pending: 0, notDone: 0, escalated: 0 };
  const escalatedTasks: DashboardChecklistRecord[] = [];
  let latestUpdatedAt = 0;

  for (const item of items) {
    const employeeCounts = countsByEmployeeName.get(item.employeeName);
    totals.total += 1;
    if (employeeCounts) employeeCounts.total += 1;

    if (item.status === "DONE") {
      totals.done += 1;
      if (employeeCounts) employeeCounts.done += 1;
    } else if (item.status === "PENDING") {
      totals.pending += 1;
      if (employeeCounts) employeeCounts.pending += 1;
    } else {
      totals.notDone += 1;
      if (employeeCounts) employeeCounts.notDone += 1;
    }

    if (item.escalated) {
      totals.escalated += 1;
      if (employeeCounts) employeeCounts.escalated += 1;
      escalatedTasks.push(item);
    }
    latestUpdatedAt = Math.max(latestUpdatedAt, item.updatedAt.getTime());
  }

  const employeeStats = employees.flatMap((employee) => {
    const counts = countsByEmployeeName.get(employee.name);
    if (!counts || counts.total === 0) return [];
    return [{
      ...employee,
      ...counts,
      progress: Math.round((counts.done / counts.total) * 100),
    }];
  });

  return { employeeStats, totals, escalatedTasks, latestUpdatedAt };
}
