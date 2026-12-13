import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { DataTable } from "@/components/ui/DataTable";
import { PageEmptyState } from "@/components/ui/PageEmptyState";
import { PauseCircle } from "lucide-react";
import { dateKey } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Task pause log" };

export default async function TaskPausesPage() {
  const pauses = await prisma.taskPause.findMany({
    orderBy: { startDate: "desc" },
    include: { taskMaster: { select: { taskCode: true, taskDescription: true } } },
  });

  return (
    <AdminPageShell eyebrow="Admin" title="Task pause log" accent="bg-sun-yellow" icon={PauseCircle}>
      <DataTable
        columns={[{ key: "task", label: "Task", sortable: true }, { key: "range", label: "Date range" }, { key: "reason", label: "Reason" }]}
        rows={pauses.map((pause) => ({ id: pause.id, searchText: `${pause.taskMaster.taskCode} ${pause.taskMaster.taskDescription} ${pause.reason}`, sortValues: { task: pause.taskMaster.taskCode }, cells: [`${pause.taskMaster.taskCode} — ${pause.taskMaster.taskDescription}`, `${dateKey(pause.startDate)} to ${dateKey(pause.endDate)}`, pause.reason] }))}
        empty={<PageEmptyState title="No paused tasks" description="This list fills when recurring work is paused for a date range." href="/admin/tasks" actionLabel="Review task master" />}
      />
    </AdminPageShell>
  );
}
