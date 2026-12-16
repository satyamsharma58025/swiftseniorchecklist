import type { TaskRow } from "@/app/manager/tasks/_components/task-row";

export type TaskManagementEmployee = {
  id: string;
  name: string;
  active: boolean;
  designation: string;
  department: string;
};

export type TaskManagementTask = TaskRow & {
  employeeId: string;
  employeeActive: boolean;
  assignedEmployeeId: string;
  assignedEmployeeName: string;
  assignedEmployeeActive: boolean;
  nextAssignedEmployeeName: string | null;
  nextAssignedDate: string | null;
  hasPause: boolean;
  oneOff: boolean;
};

export type EmployeeTaskGroup = {
  employee: TaskManagementEmployee;
  tasks: TaskManagementTask[];
};

export function employeeMatchesQuery(employee: TaskManagementEmployee, query: string): boolean {
  return Boolean(query) && [
    employee.name,
    employee.designation,
    employee.department,
  ].some((value) => value.toLocaleLowerCase().includes(query));
}

export function shouldKeepEmptyEmployeeCard(
  employee: TaskManagementEmployee,
  query: string,
  isDefaultActiveView: boolean,
): boolean {
  return employee.active && (isDefaultActiveView || employeeMatchesQuery(employee, query));
}

export function groupTasksByEmployee(
  employees: TaskManagementEmployee[],
  tasks: TaskManagementTask[],
): EmployeeTaskGroup[] {
  const groups = new Map<string, EmployeeTaskGroup>();

  for (const employee of employees) {
    if (employee.active) groups.set(employee.id, { employee, tasks: [] });
  }

  for (const task of tasks) {
    let group = groups.get(task.assignedEmployeeId);
    if (!group) {
      const owner = employees.find((employee) => employee.id === task.assignedEmployeeId);
      group = {
        employee: owner ?? {
          id: task.assignedEmployeeId,
          name: task.assignedEmployeeName,
          active: task.assignedEmployeeActive,
          designation: "",
          department: "",
        },
        tasks: [],
      };
      groups.set(task.assignedEmployeeId, group);
    }
    group.tasks.push(task);
  }

  return [...groups.values()]
    .filter((group) => group.employee.active || group.tasks.length > 0)
    .map((group) => ({
      ...group,
      tasks: group.tasks.sort((left, right) => left.taskCode.localeCompare(right.taskCode)),
    }))
    .sort((left, right) => {
      if (left.employee.active !== right.employee.active) return left.employee.active ? -1 : 1;
      return left.employee.name.localeCompare(right.employee.name);
    });
}
