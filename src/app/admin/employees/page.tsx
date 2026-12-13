import { EmployeeActions } from "@/app/admin/employees/_components/EmployeeActions";
import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { DataTable } from "@/components/ui/DataTable";
import { PageEmptyState } from "@/components/ui/PageEmptyState";
import { prisma } from "@/lib/prisma";
import { Users } from "lucide-react";

export const metadata = { title: "Employees" };

export default async function AdminEmployeesPage() {
  const employees = await prisma.employee.findMany({
    orderBy: { name: "asc" },
    include: { supervisor: { select: { name: true } }, plantHead: { select: { name: true } } },
  });

  return (
    <AdminPageShell eyebrow="Roster" title="Employees" accent="bg-sun-yellow" icon={Users} primaryAction={
      <p className="border-[3px] border-ink bg-white px-3 py-2 text-[10px] font-black uppercase tracking-[0.16em]">Add only via this screen</p>
    }>
      <DataTable
        columns={[
          { key: "name", label: "Name", sortable: true },
          { key: "department", label: "Department", sortable: true },
          { key: "designation", label: "Designation", sortable: true },
          { key: "supervisor", label: "Supervisor" },
          { key: "status", label: "Status" },
          { key: "actions", label: "Actions" },
        ]}
        rows={employees.map((employee) => ({
          id: employee.id,
          searchText: `${employee.name} ${employee.department} ${employee.designation}`,
          sortValues: { name: employee.name, department: employee.department, designation: employee.designation },
          cells: [
            <span key="name" className="font-black">{employee.name}</span>,
            employee.department,
            employee.designation,
            employee.supervisor?.name ?? "—",
            <span key="status" className={employee.active ? "sticker bg-brand-green" : "sticker bg-paper"}>{employee.active ? "Active" : "Inactive"}</span>,
            <EmployeeActions key="actions" employeeId={employee.id} employeeName={employee.name} active={employee.active} />,
          ],
        }))}
        empty={<PageEmptyState title="Employee roster is empty" description="Import the active employee roster before assigning tasks." href="/admin/tasks" actionLabel="Open task master" />}
      />
    </AdminPageShell>
  );
}
