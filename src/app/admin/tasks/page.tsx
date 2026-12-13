import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { DataTable } from "@/components/ui/DataTable";
import { PageEmptyState } from "@/components/ui/PageEmptyState";
import { ClipboardList } from "lucide-react";
import { DeleteTaskButton } from "@/app/admin/tasks/_components/DeleteTaskButton";
import { TaskForm } from "@/app/admin/tasks/_components/TaskForm";
import { TaskPageTabs } from "@/app/admin/tasks/_components/TaskPageTabs";
import { TaskEditor } from "@/app/manager/tasks/_components/TaskEditor";
import type { TaskRow } from "@/app/manager/tasks/_components/task-row";
import { prisma } from "@/lib/prisma";
import { istDateKey } from "@/lib/dates";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";

export const metadata = { title: "Task master" };

export default async function AdminTasksPage({ searchParams }: { searchParams?: Promise<{ tab?: string }> }) {
  const params = (await searchParams) ?? {};
  const session = await getServerSession(authOptions);
  const canWrite = session?.user.role === "MANAGER";
  const [tasks, employees] = await Promise.all([
    prisma.taskMaster.findMany({
      orderBy: { taskCode: "asc" },
      include: { employee: { select: { name: true, active: true } } },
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

  return (
    <AdminPageShell eyebrow="Admin" title="Task Master" accent="bg-cyber-cyan" icon={ClipboardList} primaryAction={
      <div className="border-[3px] border-ink bg-white px-3 py-2 text-[10px] font-black uppercase tracking-[0.16em]">{tasks.length} total tasks</div>
    }>
      <TaskPageTabs
        initialTab={params.tab ?? "master"}
        canWrite={canWrite}
        master={<>{canWrite ? <TaskForm employees={employees} /> : null}<DataTable
        columns={[
          { key: "code", label: "Code", sortable: true },
          { key: "employee", label: "Employee", sortable: true },
          { key: "cadence", label: "Cadence", sortable: true },
          { key: "priority", label: "Priority", sortable: true },
          { key: "status", label: "Status" },
          { key: "actions", label: "Actions" },
        ]}
        rows={tasks.map((task) => ({
          id: task.id,
          searchText: `${task.taskCode} ${task.employee.name} ${task.cadence} ${task.priority}`,
          sortValues: { code: task.taskCode, employee: task.employee.name, cadence: task.cadence, priority: task.priority },
          filterValues: {
            employee: task.employee.name,
            cadence: task.cadence,
            active: task.active ? "Active" : "Inactive",
            priority: task.priority,
          },
          cells: [
            <span key="code" className="font-black">{task.taskCode}</span>,
            task.employee.name,
            task.cadence,
            task.priority,
            <span key="status" className={task.active && task.employee.active ? "sticker bg-brand-green" : "sticker bg-paper"}>{!task.employee.active ? "Employee archived" : task.active ? "Active" : "Inactive"}</span>,
            canWrite ? <DeleteTaskButton key="actions" taskId={task.id} taskCode={task.taskCode} /> : null,
          ],
        }))}
        filters={[
          { key: "employee", label: "Employee", options: [...new Set(tasks.map((task) => task.employee.name))].sort() },
          { key: "cadence", label: "Cadence", options: [...new Set(tasks.map((task) => task.cadence))].sort() },
          { key: "active", label: "Status", options: ["Active", "Inactive"] },
          { key: "priority", label: "Priority", options: ["HIGH", "MEDIUM", "LOW"] },
        ]}
        empty={<PageEmptyState title="No recurring tasks configured" description="Use the task form above to create the first recurring task." href="#task-form" actionLabel="Go to task form" />}
      /></>}
        schedules={<TaskEditor initialTasks={taskRows} todayKey={istDateKey()} />}
      />
    </AdminPageShell>
  );
}
