import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { ScorecardDashboard } from "@/app/employees/scorecard/_components/ScorecardDashboard";
import { addDays, dateKey, dbDate, istDateKey } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { ChartColumnIncreasing } from "lucide-react";

export const metadata = { title: "Employee scorecard" };

export default async function ScorecardPage() {
  const today = istDateKey();
  const firstDate = dateKey(addDays(dbDate(today), -89));
  const [employees, activity] = await Promise.all([
    prisma.employee.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, designation: true, department: true, active: true },
    }),
    prisma.dailyChecklistItem.groupBy({
      by: ["employeeName", "date", "status"],
      where: { date: { gte: dbDate(firstDate), lte: dbDate(today) } },
      _count: { _all: true },
    }),
  ]);

  return (
    <AdminPageShell
      eyebrow="People · Performance"
      title="Employee scorecard"
      description="Compare checklist completion, spot employees who need support, and review progress over a consistent reporting window."
      accent="bg-electric-lime"
      icon={ChartColumnIncreasing}
      primaryAction={<div className="border-[3px] border-ink bg-white px-3 py-2 text-xs font-bold">Reporting through <time dateTime={today}>{today}</time></div>}
    >
      <ScorecardDashboard
        today={today}
        employees={employees}
        activity={activity.map((row) => ({
          employeeName: row.employeeName,
          date: dateKey(row.date),
          status: row.status,
          count: row._count._all,
        }))}
      />
    </AdminPageShell>
  );
}
