import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { DataTable } from "@/components/ui/DataTable";
import { PageEmptyState } from "@/components/ui/PageEmptyState";
import { CalendarDays } from "lucide-react";
import { dateKey } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Holiday calendar" };

export default async function HolidaysPage() {
  const holidays = await prisma.holiday.findMany({
    orderBy: { date: "asc" },
  });

  return (
    <AdminPageShell eyebrow="Admin" title="Holiday calendar" accent="bg-electric-lime" icon={CalendarDays}>
      <DataTable
        columns={[{ key: "date", label: "Date", sortable: true }, { key: "name", label: "Name", sortable: true }, { key: "applies", label: "Applies to" }, { key: "notes", label: "Notes" }]}
        rows={holidays.map((holiday) => ({ id: holiday.id, searchText: `${holiday.name} ${holiday.appliesTo}`, sortValues: { date: dateKey(holiday.date), name: holiday.name }, cells: [dateKey(holiday.date), <span key="name" className="font-black">{holiday.name}</span>, holiday.appliesTo, holiday.notes ?? "—"] }))}
        empty={<PageEmptyState title="No holidays configured" description="Checklist cadence will continue without holiday exclusions until dates are added." href="/dashboard" actionLabel="Open dashboard" />}
      />
    </AdminPageShell>
  );
}
