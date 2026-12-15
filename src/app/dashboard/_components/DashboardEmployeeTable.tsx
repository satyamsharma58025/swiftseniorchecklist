"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";

export type DashboardEmployee = {
  id: string;
  name: string;
  designation: string;
  total: number;
  done: number;
  pending: number;
  notDone: number;
  escalated: number;
  progress: number;
};

export type StatusFilter = "ALL" | "NEEDS_ATTENTION" | "IN_PROGRESS" | "COMPLETE";
export type SortOrder = "NEEDS_ATTENTION" | "PROGRESS" | "NAME";

export function selectDashboardEmployees(
  employees: DashboardEmployee[],
  {
    query = "",
    status = "ALL",
    sort = "NEEDS_ATTENTION",
  }: {
    query?: string;
    status?: StatusFilter;
    sort?: SortOrder;
  } = {},
) {
  const needle = query.trim().toLowerCase();
  return employees
    .filter((employee) => {
      if (needle && !`${employee.name} ${employee.designation}`.toLowerCase().includes(needle)) return false;
      if (status === "NEEDS_ATTENTION") return employee.escalated > 0 || employee.notDone > 0;
      if (status === "IN_PROGRESS") return employee.progress > 0 && employee.progress < 100;
      if (status === "COMPLETE") return employee.progress === 100;
      return true;
    })
    .sort((first, second) => {
      if (sort === "NAME") return first.name.localeCompare(second.name);
      if (sort === "PROGRESS") return first.progress - second.progress || first.name.localeCompare(second.name);
      const firstAttention = first.escalated * 100 + first.notDone * 10 + first.pending;
      const secondAttention = second.escalated * 100 + second.notDone * 10 + second.pending;
      return secondAttention - firstAttention || first.progress - second.progress || first.name.localeCompare(second.name);
    });
}

export function DashboardEmployeeTable({
  date,
  employees,
  assignedCount,
}: {
  date: string;
  employees: DashboardEmployee[];
  assignedCount: number;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [sortOrder, setSortOrder] = useState<SortOrder>("NEEDS_ATTENTION");
  const deferredQuery = useDeferredValue(query);

  const visible = useMemo(
    () => selectDashboardEmployees(employees, {
      query: deferredQuery,
      status: statusFilter,
      sort: sortOrder,
    }),
    [deferredQuery, employees, sortOrder, statusFilter],
  );

  function changeDate(nextDate: string) {
    if (!nextDate || nextDate === date) return;
    router.push(`/dashboard?date=${encodeURIComponent(nextDate)}`);
  }

  return (
    <section className="neo-border bg-white p-5 neo-shadow-sm md:p-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.24em] text-ink/70">Employee overview</p>
          <h2 className="brand-display mt-2 text-2xl text-ink">Task distribution</h2>
          <p className="mt-1 text-sm text-ink/70">{assignedCount} employees have tasks on {date}</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-[10px] font-black uppercase tracking-[0.14em] text-ink/70">
            Date
            <input
              type="date"
              value={date}
              onChange={(event) => changeDate(event.target.value)}
              className="neo-border mt-1 min-h-11 w-full bg-paper px-3 text-sm font-bold text-ink"
            />
          </label>
          <label className="text-[10px] font-black uppercase tracking-[0.14em] text-ink/70">
            Search
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name or designation"
              className="neo-border mt-1 min-h-11 w-full bg-paper px-3 text-sm font-bold text-ink"
            />
          </label>
          <label className="text-[10px] font-black uppercase tracking-[0.14em] text-ink/70">
            Status
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
              className="neo-border mt-1 min-h-11 w-full bg-paper px-3 text-sm font-bold text-ink"
            >
              <option value="ALL">All employees</option>
              <option value="NEEDS_ATTENTION">Needs attention</option>
              <option value="IN_PROGRESS">In progress</option>
              <option value="COMPLETE">Complete</option>
            </select>
          </label>
          <label className="text-[10px] font-black uppercase tracking-[0.14em] text-ink/70">
            Sort
            <select
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value as SortOrder)}
              className="neo-border mt-1 min-h-11 w-full bg-paper px-3 text-sm font-bold text-ink"
            >
              <option value="NEEDS_ATTENTION">Needs attention first</option>
              <option value="PROGRESS">Lowest progress first</option>
              <option value="NAME">Employee name</option>
            </select>
          </label>
        </div>
      </div>

      <p aria-live="polite" className="mt-4 text-xs font-bold text-ink/70">
        Showing {visible.length} of {employees.length} employees
      </p>

      {visible.length === 0 ? (
        <div className="mt-4 border-[3px] border-ink bg-paper p-8 text-center">
          <p className="brand-display text-2xl">No employees match</p>
          <p className="mt-2 text-sm text-ink/70">Change the search or status filter to see more employees.</p>
        </div>
      ) : (
        <div data-table-scroll className="mt-4 overflow-x-auto">
          <table data-responsive-table="true" className="min-w-full border-separate border-spacing-y-2">
            <thead>
              <tr className="text-left text-[10px] font-black uppercase tracking-[0.18em] text-ink/70">
                <th className="px-2 py-2">Employee</th>
                <th className="px-2 py-2">Done</th>
                <th className="px-2 py-2">Open</th>
                <th className="px-2 py-2">Progress</th>
                <th className="px-2 py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((employee) => (
                <tr key={employee.id} className="neo-border bg-paper align-middle">
                  <td data-label="Employee" className="px-3 py-3">
                    <p className="text-sm font-black uppercase tracking-[0.04em] text-ink">{employee.name}</p>
                    <p className="text-[10px] uppercase tracking-[0.14em] text-ink/60">{employee.designation}</p>
                  </td>
                  <td data-label="Done" className="px-3 py-3">
                    <span className="font-black text-brand-green">{employee.done}</span>
                    <span className="text-xs text-ink/60"> / {employee.total}</span>
                  </td>
                  <td data-label="Open" className="px-3 py-3 text-sm font-bold text-ink">
                    {employee.pending + employee.notDone}
                    {employee.escalated ? <span className="ml-2 sticker bg-hot-pink text-[10px]">{employee.escalated} escalated</span> : null}
                  </td>
                  <td data-label="Progress" className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2.5 w-24 border-[2px] border-ink bg-white">
                        <div className="h-full bg-brand-green" style={{ width: `${employee.progress}%` }} />
                      </div>
                      <span className="text-[10px] font-black uppercase tracking-[0.14em] text-ink">{employee.progress}%</span>
                    </div>
                  </td>
                  <td data-label="Action" className="px-3 py-3">
                    <Link
                      href={`/checklist/${date}?employeeId=${employee.id}`}
                      className="neo-press border-[3px] border-ink bg-white px-3 py-2 text-[10px] font-black uppercase tracking-[0.14em] text-ink"
                    >
                      Review
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
