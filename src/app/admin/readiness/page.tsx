import { Gauge } from "lucide-react";

import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { DataTable } from "@/components/ui/DataTable";
import { addDays, istDateKey } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { loadReadinessRows } from "@/lib/readiness";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dispatch readiness" };

export default async function ReadinessPage({ searchParams }: { searchParams?: Promise<{ date?: string }> }) {
  const params = (await searchParams) ?? {};
  const targetDate = params.date ?? istDateKey(addDays(istDateKey(), 1));
  const [rows, inactiveCount] = await Promise.all([
    loadReadinessRows(targetDate),
    prisma.taskMaster.count({ where: { active: false } }),
  ]);
  const ready = rows.filter((row) => row.ready).length;

  return (
    <AdminPageShell eyebrow="Operations" title="Dispatch readiness" description={`For ${targetDate}: ${ready} ready / ${rows.length - ready} blocked`} accent="bg-cyber-cyan" icon={Gauge}>
      <form method="get" className="border-[3px] border-ink bg-white p-4">
        <label className="block text-sm font-black">Target IST date<input name="date" type="date" defaultValue={targetDate} className="neo-border mt-2 w-full px-3 py-2" /></label>
        <button type="submit" className="neo-press neo-border mt-3 bg-sun-yellow px-4 py-2 font-black">Refresh</button>
      </form>
      <a href="/admin/tasks?inactiveOnly=true&tab=master" className="neo-border inline-flex bg-sun-yellow px-4 py-3 font-black">
        {inactiveCount} inactive tasks
      </a>
      <DataTable
        columns={[
          { key: "employee", label: "Employee", sortable: true },
          { key: "status", label: "Status" },
          { key: "reason", label: "First blocking reason" },
          { key: "due", label: "Due tasks", sortable: true },
          { key: "fix", label: "Fix" },
        ]}
        rows={rows.map((row) => ({
          id: row.employeeId,
          searchText: `${row.employeeName} ${row.reason}`,
          sortValues: { employee: row.employeeName, due: row.dueTaskCount },
          filterValues: { status: row.ready ? "Ready" : "Blocked" },
          cells: [
            <span key="name" className="font-black">{row.employeeName}</span>,
            <span key="status" className={`sticker ${row.ready ? "bg-brand-green" : "bg-hot-pink"}`}>{row.ready ? "Ready" : "Blocked"}</span>,
            row.reason,
            row.dueTaskCount,
            <a key="fix" href={row.fixHref} className="font-bold underline">Open fix</a>,
          ],
        }))}
        filters={[{ key: "status", label: "Status", options: ["Ready", "Blocked"] }]}
        empty={<p className="p-5 font-bold">No active employees found.</p>}
      />
    </AdminPageShell>
  );
}
