import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { DataTable } from "@/components/ui/DataTable";
import { PageEmptyState } from "@/components/ui/PageEmptyState";
import { ArrowLeftRight } from "lucide-react";
import { dateKey } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Reassignment history" };

export default async function ReassignmentsPage() {
  const [records, employees] = await Promise.all([
    prisma.reassignment.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        taskMaster: { select: { taskCode: true, taskDescription: true } },
      },
    }),
    prisma.employee.findMany({
      select: { id: true, name: true },
    }),
  ]);

  const employeeMap = new Map(employees.map((employee) => [employee.id, employee.name]));

  return (
    <AdminPageShell eyebrow="Admin" title="Reassignment history" accent="bg-cyber-cyan" icon={ArrowLeftRight}>
      <DataTable
        columns={[{ key: "task", label: "Task", sortable: true }, { key: "from", label: "From" }, { key: "to", label: "To" }, { key: "date", label: "Effective date", sortable: true }, { key: "reason", label: "Reason" }]}
        rows={records.map((record) => ({
          id: record.id,
          searchText: `${record.taskMaster?.taskCode ?? ""} ${record.reason}`,
          sortValues: { task: record.taskMaster?.taskCode ?? "", date: dateKey(record.effectiveDate) },
          cells: [record.taskMaster ? `${record.taskMaster.taskCode} — ${record.taskMaster.taskDescription}` : "Unknown task", employeeMap.get(record.previousEmployeeId) ?? "Unknown employee", employeeMap.get(record.newEmployeeId) ?? "Unknown employee", dateKey(record.effectiveDate), record.reason],
        }))}
        empty={<PageEmptyState title="No reassignment history" description="Task ownership changes will be listed here after they are recorded." href="/admin/tasks" actionLabel="Review task master" />}
      />
    </AdminPageShell>
  );
}
