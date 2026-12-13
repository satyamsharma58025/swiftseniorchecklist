import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { DataTable } from "@/components/ui/DataTable";
import { PageEmptyState } from "@/components/ui/PageEmptyState";
import { ListChecks } from "lucide-react";
import { istDateKey } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Checklist templates" };

export default async function TemplatesPage() {
  const templates = await prisma.assignmentQueueItem.findMany({
    orderBy: { createdAt: "desc" },
    include: { employee: { select: { name: true } } },
    take: 25,
  });

  return (
    <AdminPageShell eyebrow="Admin" title="Checklist templates" accent="bg-hot-pink" icon={ListChecks}>
      <DataTable
        columns={[{ key: "employee", label: "Employee", sortable: true }, { key: "task", label: "Task", sortable: true }, { key: "priority", label: "Priority" }, { key: "source", label: "Queue source" }]}
        rows={templates.map((template) => ({ id: template.id, searchText: `${template.employee.name} ${template.taskDescription}`, sortValues: { employee: template.employee.name, task: template.taskDescription }, cells: [template.employee.name, template.taskDescription, template.priority, template.source] }))}
        empty={<PageEmptyState title="No queue templates yet" description="Generated queue items will appear here after checklist setup." href={`/queue/${istDateKey()}`} actionLabel="Open assignment queue" />}
      />
    </AdminPageShell>
  );
}
