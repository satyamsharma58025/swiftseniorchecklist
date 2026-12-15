import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import swiftLogo from "../../../swift_logo.png";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PageEmptyState } from "@/components/ui/PageEmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { dbDate, istDateKey } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { DashboardEmployeeTable } from "@/app/dashboard/_components/DashboardEmployeeTable";
import { DashboardAutoRefresh } from "@/app/dashboard/_components/DashboardAutoRefresh";
import { DashboardHealthPanel, DashboardHealthSkeleton } from "@/app/dashboard/_components/DashboardHealthPanel";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: Promise<{ date?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const today = istDateKey();
  let selectedDate = today;
  if (params.date) {
    try {
      dbDate(params.date);
      selectedDate = params.date;
    } catch {
      selectedDate = today;
    }
  }
  const date = dbDate(selectedDate);
  const [employees, items, inactiveTaskCount] = await Promise.all([
    prisma.employee.findMany({
      select: { id: true, name: true, designation: true },
      orderBy: { name: "asc" },
    }),
    prisma.dailyChecklistItem.findMany({
      where: { date },
      select: {
        id: true,
        employeeName: true,
        taskDescription: true,
        supervisorName: true,
        status: true,
        escalated: true,
        priority: true,
        reminderCount: true,
        updatedAt: true,
      },
      orderBy: [{ employeeName: "asc" }, { taskDescription: "asc" }],
    }),
    prisma.taskMaster.count({ where: { active: false } }),
  ]);

  const employeeStats = employees.map((employee) => {
    const employeeRows = items.filter((item) => item.employeeName === employee.name);
    const total = employeeRows.length;
    const done = employeeRows.filter((item) => item.status === "DONE").length;
    const pending = employeeRows.filter((item) => item.status === "PENDING").length;
    const notDone = employeeRows.filter((item) => item.status === "NOT_DONE").length;
    const escalated = employeeRows.filter((item) => item.escalated).length;
    return {
      id: employee.id,
      name: employee.name,
      designation: employee.designation,
      total,
      done,
      pending,
      notDone,
      escalated,
      progress: total === 0 ? 0 : Math.round((done / total) * 100),
    };
  }).filter((employee) => employee.total > 0);

  const totals = {
    total: items.length,
    done: items.filter((item) => item.status === "DONE").length,
    pending: items.filter((item) => item.status === "PENDING").length,
    notDone: items.filter((item) => item.status === "NOT_DONE").length,
    escalated: items.filter((item) => item.escalated).length,
  };

  const assignedEmployeesCount = employeeStats.length;
  const escalatedTasks = items.filter((item) => item.escalated);
  const latestUpdatedAt = items.reduce(
    (latest, item) => Math.max(latest, item.updatedAt.getTime()),
    0,
  );

  return (
    <div className="min-h-screen py-5 text-ink md:py-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <DashboardAutoRefresh
          date={selectedDate}
          latestUpdatedAt={latestUpdatedAt ? new Date(latestUpdatedAt).toISOString() : null}
          intervalSeconds={60}
        />
        <PageHeader>
        <header className="border-[3px] border-ink bg-ink px-5 py-6 text-paper neo-shadow-lg md:px-7">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="flex items-center gap-4">
              <div className="neo-border flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden bg-white neo-shadow-sm">
                <Image
                  src={swiftLogo}
                  alt="Swift Strips India logo"
                  width={80}
                  height={80}
                  priority
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.32em] text-sun-yellow">Swift Strips India</p>
                <h1 className="brand-display mt-2 text-3xl md:text-4xl">Operational Dashboard</h1>
                <p className="mt-2 text-sm text-paper/80">Daily checklist performance and employee task status for {selectedDate}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="border-[3px] border-paper bg-white px-3 py-2 text-[10px] font-black uppercase tracking-[0.16em] text-ink">
                {today}
              </span>
              <Link href={`/checklist/${today}`} className="neo-press border-[3px] border-paper bg-electric-lime px-3 py-2 text-[10px] font-black uppercase tracking-[0.16em] text-ink">
                Open checklist
              </Link>
            </div>
          </div>
        </header>
        </PageHeader>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[
            { label: "Total tasks", value: totals.total, tone: "bg-paper", status: null },
            { label: "Done", value: totals.done, tone: "bg-brand-green", status: "DONE" as const },
            { label: "Pending", value: totals.pending, tone: "bg-sun-yellow", status: "PENDING" as const },
            { label: "Not done", value: totals.notDone, tone: "bg-hot-pink", status: "NOT_DONE" as const },
            { label: "Escalated", value: totals.escalated, tone: "bg-ink text-paper", status: "ESCALATED" as const },
          ].map((card) => (
            <div key={card.label} className={`neo-border p-5 neo-shadow-sm ${card.tone}`}>
              {card.status ? <StatusBadge status={card.status} /> : <p className="text-xs font-bold">{card.label}</p>}
              <p className="brand-display mt-3 text-4xl leading-none">{card.value}</p>
            </div>
          ))}
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.45fr_0.55fr]">
          <Suspense fallback={<DashboardHealthSkeleton />}>
            <DashboardHealthPanel today={today} inactiveTasks={inactiveTaskCount} />
          </Suspense>

          <DashboardEmployeeTable
            date={selectedDate}
            employees={employeeStats}
            assignedCount={assignedEmployeesCount}
          />

          <aside className="space-y-6">
            <div className="neo-border bg-white p-5 neo-shadow-sm">
              <p className="text-[10px] font-black uppercase tracking-[0.24em] text-ink/70">Attention required</p>
              <h2 className="brand-display mt-2 text-2xl text-ink">Escalations</h2>

              {escalatedTasks.length === 0 ? (
                <div className="mt-4">
                  <PageEmptyState title="No escalations today" description="Review the checklist for open or not-done tasks." href={`/checklist/${today}`} actionLabel="Review checklist" />
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {escalatedTasks.map((item) => (
                    <div key={`${item.employeeName}-${item.taskDescription}`} className="neo-border bg-hot-pink p-3">
                      <p className="text-sm font-black uppercase tracking-[0.04em] text-ink">{item.employeeName}</p>
                      <p className="mt-1 text-xs text-ink/80">{item.taskDescription}</p>
                      <StatusBadge status="ESCALATED" className="mt-2" />
                      <p className="mt-2 text-[10px] font-black uppercase tracking-[0.14em] text-ink/70">Supervisor: {item.supervisorName}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </aside>
        </section>
      </div>
    </div>
  );
}
