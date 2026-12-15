import { getServerSession } from "next-auth/next";
import { ClipboardList } from "lucide-react";

import { authOptions } from "@/auth";
import { EmployeeTaskCards } from "@/app/admin/tasks/_components/EmployeeTaskCards";
import type { TaskManagementEmployee, TaskManagementTask } from "@/app/admin/tasks/_components/employee-task-groups";
import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { dbDate, istDateKey } from "@/lib/dates";
import { isOneOffTaskCode } from "@/lib/task-schedule";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Task master" };

export default async function AdminTasksPage({
  searchParams,
}: {
  searchParams?: Promise<{ inactiveOnly?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const session = await getServerSession(authOptions);
  const canWrite = session?.user.role === "MANAGER";
  const todayKey = istDateKey();
  const today = dbDate(todayKey);
  const [tasks, employees] = await Promise.all([
    prisma.taskMaster.findMany({
      orderBy: [{ employee: { name: "asc" } }, { taskCode: "asc" }],
      include: {
        employee: { select: { id: true, name: true, active: true } },
        pauses: { select: { id: true } },
        reassignments: {
          where: { effectiveDate: { lte: today } },
          orderBy: { effectiveDate: "desc" },
          take: 1,
          select: { newEmployeeId: true },
        },
      },
    }),
    prisma.employee.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, active: true, designation: true, department: true },
    }),
  ]);
  const employeeById = new Map(employees.map((employee) => [employee.id, employee]));
  const futureReassignments = tasks.length
    ? await prisma.reassignment.findMany({
        where: { taskMasterId: { in: tasks.map((task) => task.id) }, effectiveDate: { gt: today } },
        orderBy: [{ effectiveDate: "asc" }, { createdAt: "asc" }],
        select: { taskMasterId: true, newEmployeeId: true, effectiveDate: true },
      })
    : [];
  const nextReassignmentByTask = new Map<string, (typeof futureReassignments)[number]>();
  for (const reassignment of futureReassignments) {
    if (!nextReassignmentByTask.has(reassignment.taskMasterId)) {
      nextReassignmentByTask.set(reassignment.taskMasterId, reassignment);
    }
  }

  const employeeRows: TaskManagementEmployee[] = employees.map((employee) => ({
    id: employee.id,
    name: employee.name,
    active: employee.active,
    designation: employee.designation,
    department: employee.department,
  }));
  const taskRows: TaskManagementTask[] = tasks.map((task) => {
    const assignedEmployeeId = task.reassignments[0]?.newEmployeeId ?? task.employeeId;
    const assignedEmployee = employeeById.get(assignedEmployeeId) ?? task.employee;
    const nextReassignment = nextReassignmentByTask.get(task.id);
    return {
      id: task.id,
      taskCode: task.taskCode,
      employeeId: task.employeeId,
      employeeName: task.employee.name,
      employeeActive: task.employee.active,
      assignedEmployeeId,
      assignedEmployeeName: assignedEmployee.name,
      assignedEmployeeActive: assignedEmployee.active,
      nextAssignedEmployeeName: nextReassignment
        ? employeeById.get(nextReassignment.newEmployeeId)?.name ?? "Unknown employee"
        : null,
      nextAssignedDate: nextReassignment?.effectiveDate.toISOString().slice(0, 10) ?? null,
      taskDescription: task.taskDescription,
      cadence: task.cadence,
      scheduleDetail: task.scheduleDetail,
      priority: task.priority,
      escalationThreshold: task.escalationThreshold,
      startDate: task.startDate?.toISOString().slice(0, 10) ?? null,
      endDate: task.endDate?.toISOString().slice(0, 10) ?? null,
      category: task.category,
      notes: task.notes,
      active: task.active,
      updatedAt: task.updatedAt.toISOString(),
      hasPause: task.pauses.length > 0,
      oneOff: isOneOffTaskCode(task.taskCode),
    };
  });

  return (
    <AdminPageShell
      eyebrow="Admin"
      title="Task Master"
      accent="bg-sun-yellow"
      icon={ClipboardList}
      primaryAction={
        <div className="border-[3px] border-ink bg-white px-3 py-2 text-[10px] font-black uppercase tracking-[0.16em]">
          {tasks.length} total tasks
        </div>
      }
    >
      <div className="mb-5 neo-border border-l-[8px] border-l-brand-saffron bg-white px-4 py-3 text-sm text-ink/75 neo-shadow-sm">
        Tasks are grouped by their effective employee assignment. Search the full task description, review upcoming transfers, and manage each task from its employee card.
      </div>
      <EmployeeTaskCards
        key={params.inactiveOnly === "true" ? "inactive-tasks" : "active-tasks"}
        employees={employeeRows}
        initialTasks={taskRows}
        canWrite={canWrite}
        inactiveOnly={params.inactiveOnly === "true"}
        todayKey={todayKey}
      />
    </AdminPageShell>
  );
}
