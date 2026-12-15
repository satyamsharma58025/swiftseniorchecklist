import { EmployeeActions } from "@/app/admin/employees/_components/EmployeeActions";
import { EmployeeCreateButton } from "@/app/admin/employees/_components/EmployeeCreateButton";
import { EmployeeEditButton } from "@/app/admin/employees/_components/EmployeeEditButton";
import { DesignationBulkEditor } from "@/app/admin/employees/_components/DesignationBulkEditor";
import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { DataTable } from "@/components/ui/DataTable";
import { PageEmptyState } from "@/components/ui/PageEmptyState";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { Users } from "lucide-react";

export const metadata = { title: "Employees" };

export default async function AdminEmployeesPage() {
  const session = await getServerSession(authOptions);
  const canWrite = session?.user.role === "MANAGER";
  const employees = await prisma.employee.findMany({
    orderBy: { name: "asc" },
    include: { supervisor: { select: { name: true } }, plantHead: { select: { name: true } } },
  });

  return (
    <AdminPageShell eyebrow="Roster" title="Employees" accent="bg-sun-yellow" icon={Users} primaryAction={canWrite ? (
      <div className="flex flex-wrap gap-2">
        <DesignationBulkEditor
          key={employees.map((employee) => `${employee.id}:${employee.designation}`).join("|")}
          employees={employees.map(({ id, name, designation }) => ({ id, name, designation }))}
        />
        <EmployeeCreateButton />
      </div>
    ) : null}>
      <DataTable
        columns={[
          { key: "name", label: "Name", sortable: true },
          { key: "department", label: "Department", sortable: true },
          { key: "designation", label: "Designation", sortable: true },
          { key: "phone", label: "Phone" },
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
            employee.phone ? <span key="phone" className="font-mono">{employee.phone}</span> : <span key="phone" className="sticker bg-hot-pink">No phone: will not receive WhatsApp</span>,
            employee.supervisor?.name ?? "—",
            <span key="status" className={employee.active ? "sticker bg-brand-green" : "sticker bg-paper"}>{employee.active ? "Active" : "Inactive"}</span>,
            <div key="actions" className="flex flex-wrap gap-2">
              {canWrite ? <EmployeeEditButton employee={employee} /> : null}
              {canWrite ? <EmployeeActions employeeId={employee.id} employeeName={employee.name} active={employee.active} /> : null}
            </div>,
          ],
        }))}
        empty={<PageEmptyState title="Employee roster is empty" description="Import the active employee roster before assigning tasks." href="/admin/tasks" actionLabel="Open task master" />}
      />
    </AdminPageShell>
  );
}
