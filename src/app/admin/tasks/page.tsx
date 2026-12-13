import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { DataTable } from "@/components/ui/DataTable";
import { PageEmptyState } from "@/components/ui/PageEmptyState";
import { ClipboardList } from "lucide-react";
import { DeleteTaskButton } from "@/app/admin/tasks/_components/DeleteTaskButton";
import { TaskForm } from "@/app/admin/tasks/_components/TaskForm";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Task master" };

export default async function AdminTasksPage() {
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

  return (
    <AdminPageShell eyebrow="Admin" title="Task Master" accent="bg-cyber-cyan" icon={ClipboardList} primaryAction={
      <div className="border-[3px] border-ink bg-white px-3 py-2 text-[10px] font-black uppercase tracking-[0.16em]">{tasks.length} active tasks</div>
    }>
      <TaskForm employees={employees} />
      <DataTable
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
          cells: [
            <span key="code" className="font-black">{task.taskCode}</span>,
            task.employee.name,
            task.cadence,
            task.priority,
            <span key="status" className={task.active && task.employee.active ? "sticker bg-brand-green" : "sticker bg-paper"}>{!task.employee.active ? "Employee archived" : task.active ? "Active" : "Inactive"}</span>,
            <DeleteTaskButton key="actions" taskId={task.id} taskCode={task.taskCode} />,
          ],
        }))}
        empty={<PageEmptyState title="No recurring tasks configured" description="Use the task form above to create the first recurring task." href="#task-form" actionLabel="Go to task form" />}
      />
    </AdminPageShell>
  );
}
