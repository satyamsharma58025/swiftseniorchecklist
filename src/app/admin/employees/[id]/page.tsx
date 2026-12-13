import { notFound } from "next/navigation";
import { UserRound } from "lucide-react";

import { EmployeeProfileTabs } from "@/app/admin/employees/[id]/_components/EmployeeProfileTabs";
import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { dateKey } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { maskPhone } from "@/lib/structured-logging";

export const dynamic = "force-dynamic";

export default async function EmployeeProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const employee = await prisma.employee.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      phone: true,
      designation: true,
      department: true,
      active: true,
      taskMasters: {
        select: { id: true, taskCode: true, taskDescription: true, cadence: true, active: true },
        orderBy: { taskCode: "asc" },
      },
    },
  });
  if (!employee) notFound();

  const [checklist, dispatch, reassignments] = await Promise.all([
    prisma.dailyChecklistItem.findMany({
      where: { taskMaster: { employeeId: id } },
      orderBy: { date: "desc" },
      take: 100,
      select: { id: true, checklistCode: true, date: true, status: true, taskDescription: true },
    }),
    prisma.dispatchLog.findMany({
      where: { employeeId: id },
      orderBy: { date: "desc" },
      take: 100,
      select: { id: true, date: true, slot: true, status: true, phone: true },
    }),
    prisma.reassignment.findMany({
      where: { OR: [{ previousEmployeeId: id }, { newEmployeeId: id }] },
      orderBy: { effectiveDate: "desc" },
      select: { id: true, effectiveDate: true, reason: true, previousEmployeeId: true, newEmployeeId: true },
    }),
  ]);

  return (
    <AdminPageShell
      eyebrow="People"
      title={employee.name}
      description={`${employee.designation} · ${employee.department} · ${employee.phone ? maskPhone(employee.phone) : "No phone"}`}
      accent={employee.active ? "bg-brand-green" : "bg-paper"}
      icon={UserRound}
      primaryAction={<span className="sticker bg-white">{employee.active ? "Active" : "Inactive"}</span>}
    >
      <EmployeeProfileTabs
        tasks={employee.taskMasters}
        checklist={checklist.map((item) => ({ ...item, date: dateKey(item.date) }))}
        dispatch={dispatch.map((item) => ({ ...item, date: dateKey(item.date), phone: maskPhone(item.phone) }))}
        reassignments={reassignments.map((item) => ({ ...item, effectiveDate: dateKey(item.effectiveDate) }))}
      />
    </AdminPageShell>
  );
}
