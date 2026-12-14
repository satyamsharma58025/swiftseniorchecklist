import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { PageEmptyState } from "@/components/ui/PageEmptyState";
import { ClipboardList } from "lucide-react";
import { TaskForm } from "@/app/admin/tasks/_components/TaskForm";
import { TaskPageTabs } from "@/app/admin/tasks/_components/TaskPageTabs";
import { TaskMasterTable } from "@/app/admin/tasks/_components/TaskMasterTable";
import { TaskEditor } from "@/app/manager/tasks/_components/TaskEditor";
import type { TaskRow } from "@/app/manager/tasks/_components/task-row";
import { prisma } from "@/lib/prisma";
import { istDateKey } from "@/lib/dates";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";

export const metadata = { title: "Task master" };

export default async function AdminTasksPage({ searchParams }: { searchParams?: Promise<{ tab?: string; inactiveOnly?: string }> }) {
  const params = (await searchParams) ?? {};
  const session = await getServerSession(authOptions);
  const canWrite = session?.user.role === "MANAGER";
  const [tasks, employees] = await Promise.all([
    prisma.taskMaster.findMany({
      orderBy: { taskCode: "asc" },
      include: {
        employee: { select: { name: true, active: true } },
        pauses: { select: { id: true } },
      },
    }),
    prisma.employee.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  const taskRows: TaskRow[] = tasks.map((task) => ({
    id: task.id,
    taskCode: task.taskCode,
    employeeName: task.employee.name,
    taskDescription: task.taskDescription,
    cadence: task.cadence,
    scheduleDetail: task.scheduleDetail ?? null,
    priority: task.priority,
    escalationThreshold: task.escalationThreshold,
    startDate: task.startDate ? task.startDate.toISOString().slice(0, 10) : null,
    endDate: task.endDate ? task.endDate.toISOString().slice(0, 10) : null,
    category: task.category ?? null,
    notes: task.notes ?? null,
    active: task.active,
    updatedAt: task.updatedAt.toISOString(),
  }));
  const masterTasks = tasks.map((task) => ({
    id: task.id,
    taskCode: task.taskCode,
    employeeName: task.employee.name,
    employeeActive: task.employee.active,
    taskDescription: task.taskDescription,
    cadence: task.cadence,
    scheduleDetail: task.scheduleDetail,
    priority: task.priority,
    active: task.active,
    updatedAt: task.updatedAt.toISOString(),
    hasPause: task.pauses.length > 0,
  }));

  return (
    <AdminPageShell eyebrow="Admin" title="Task Master" accent="bg-cyber-cyan" icon={ClipboardList} primaryAction={
      <div className="border-[3px] border-ink bg-white px-3 py-2 text-[10px] font-black uppercase tracking-[0.16em]">{tasks.length} total tasks</div>
    }>
      <TaskPageTabs
        initialTab={params.tab ?? "master"}
        canWrite={canWrite}
        master={<>
          {canWrite ? <TaskForm employees={employees} /> : null}
          {tasks.length ? (
            <TaskMasterTable
              tasks={masterTasks}
              canWrite={canWrite}
              inactiveOnly={params.inactiveOnly === "true"}
            />
          ) : (
            <PageEmptyState title="No recurring tasks configured" description="Use the task form above to create the first recurring task." href="#task-form" actionLabel="Go to task form" />
          )}
        </>}
        schedules={<TaskEditor initialTasks={taskRows} todayKey={istDateKey()} />}
      />
    </AdminPageShell>
  );
}
