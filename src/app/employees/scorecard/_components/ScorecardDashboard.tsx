"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { Search, Users, CheckCircle2, ClipboardList, Clock3, RotateCcw } from "lucide-react";

import { PageEmptyState } from "@/components/ui/PageEmptyState";
import { addDays, dateKey, dbDate } from "@/lib/dates";

type Employee = {
  id: string;
  name: string;
  designation: string;
  department: string;
  active: boolean;
};

type Activity = {
  employeeName: string;
  date: string;
  status: "PENDING" | "DONE" | "NOT_DONE";
  count: number;
};

type Scorecard = Employee & {
  total: number;
  done: number;
  pending: number;
  notDone: number;
  completion: number;
};

const inputClass = "min-h-11 w-full border-[2px] border-ink bg-white px-3 py-2 text-sm font-semibold text-ink";
const labelClass = "mb-1 block text-[10px] font-black uppercase tracking-[0.16em] text-ink/70";

function summarize(employee: Employee, activity: Activity[], fromDate: string): Scorecard {
  const relevant = activity.filter((entry) => entry.employeeName === employee.name && entry.date >= fromDate);
  const counts = relevant.reduce(
    (total, entry) => {
      total[entry.status] += entry.count;
      return total;
    },
    { DONE: 0, PENDING: 0, NOT_DONE: 0 },
  );
  const total = counts.DONE + counts.PENDING + counts.NOT_DONE;
  return {
    ...employee,
    total,
    done: counts.DONE,
    pending: counts.PENDING,
    notDone: counts.NOT_DONE,
    completion: total ? Math.round((counts.DONE / total) * 100) : 0,
  };
}

function completionBand(scorecard: Scorecard): "NO_TASKS" | "NEEDS_ATTENTION" | "ON_TRACK" | "STRONG" {
  if (scorecard.total === 0) return "NO_TASKS";
  if (scorecard.completion < 50) return "NEEDS_ATTENTION";
  if (scorecard.completion < 80) return "ON_TRACK";
  return "STRONG";
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  color,
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: typeof Users;
  color: string;
}) {
  return (
    <article className={`border-[3px] border-ink ${color} p-4 shadow-[3px_3px_0_0_var(--ink)]`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.16em] text-ink/70">{label}</p>
          <p className="mt-2 text-3xl font-black leading-none text-ink">{value}</p>
          <p className="mt-2 text-xs font-semibold text-ink/70">{detail}</p>
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-ink bg-white">
          <Icon aria-hidden="true" size={19} />
        </span>
      </div>
    </article>
  );
}

export function ScorecardDashboard({
  today,
  employees,
  activity,
}: {
  today: string;
  employees: Employee[];
  activity: Activity[];
}) {
  const [period, setPeriod] = useState(30);
  const [search, setSearch] = useState("");
  const [roster, setRoster] = useState<"ACTIVE" | "ARCHIVED" | "ALL">("ACTIVE");
  const [performance, setPerformance] = useState("ALL");
  const [sort, setSort] = useState("COMPLETION_HIGH");
  const fromDate = useMemo(() => {
    return dateKey(addDays(dbDate(today), -(period - 1)));
  }, [today, period]);

  const scorecards = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return employees
      .map((employee) => summarize(employee, activity, fromDate))
      .filter((employee) => {
        const matchesRoster = roster === "ALL" || (roster === "ACTIVE" ? employee.active : !employee.active);
        const matchesSearch = !normalizedSearch
          || [employee.name, employee.designation, employee.department]
            .some((value) => value.toLowerCase().includes(normalizedSearch));
        const band = completionBand(employee);
        const matchesPerformance = performance === "ALL" || band === performance;
        return matchesRoster && matchesSearch && matchesPerformance;
      })
      .sort((first, second) => {
        if (sort === "COMPLETION_HIGH") return second.completion - first.completion || second.total - first.total || first.name.localeCompare(second.name);
        if (sort === "COMPLETION_LOW") return first.completion - second.completion || second.total - first.total || first.name.localeCompare(second.name);
        if (sort === "TASKS") return second.total - first.total || first.name.localeCompare(second.name);
        return first.name.localeCompare(second.name);
      });
  }, [activity, employees, fromDate, performance, roster, search, sort]);

  const summary = useMemo(() => {
    const tasks = scorecards.reduce((total, employee) => total + employee.total, 0);
    const done = scorecards.reduce((total, employee) => total + employee.done, 0);
    const open = scorecards.reduce((total, employee) => total + employee.pending + employee.notDone, 0);
    return {
      employees: scorecards.length,
      tasks,
      done,
      open,
      completion: tasks ? Math.round((done / tasks) * 100) : 0,
    };
  }, [scorecards]);

  const resetFilters = () => {
    setPeriod(30);
    setSearch("");
    setRoster("ACTIVE");
    setPerformance("ALL");
    setSort("COMPLETION_HIGH");
  };

  return (
    <>
      <section aria-label="Scorecard summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Employees shown" value={summary.employees} detail={`${roster === "ACTIVE" ? "Active roster" : roster === "ARCHIVED" ? "Archived roster" : "All employees"} · ${period} days`} icon={Users} color="bg-white" />
        <MetricCard label="Tasks tracked" value={summary.tasks} detail="Checklist tasks in selected period" icon={ClipboardList} color="bg-cyber-cyan" />
        <MetricCard label="Completion rate" value={`${summary.completion}%`} detail={`${summary.done} tasks completed`} icon={CheckCircle2} color="bg-electric-lime" />
        <MetricCard label="Tasks still open" value={summary.open} detail="Pending or marked not done" icon={Clock3} color="bg-sun-yellow" />
      </section>

      <section aria-label="Scorecard filters" className="border-[3px] border-ink bg-white p-4 shadow-[3px_3px_0_0_var(--ink)] sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black">Find and compare employees</h2>
            <p className="mt-1 text-xs text-ink/70">Search by name, department, or designation, then narrow the scorecards.</p>
          </div>
          <button type="button" onClick={resetFilters} className="inline-flex min-h-10 items-center gap-2 border-2 border-ink bg-paper px-3 text-xs font-bold text-ink hover:bg-sun-yellow">
            <RotateCcw aria-hidden="true" size={15} /> Reset filters
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(15rem,2fr)_repeat(4,minmax(9rem,1fr))]">
          <label>
            <span className={labelClass}>Search employee</span>
            <span className="relative block">
              <Search aria-hidden="true" size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/60" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, department, role…" className={`${inputClass} pl-9`} />
            </span>
          </label>
          <label>
            <span className={labelClass}>Reporting period</span>
            <select value={period} onChange={(event) => setPeriod(Number(event.target.value))} className={inputClass}>
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
          </label>
          <label>
            <span className={labelClass}>Employee status</span>
            <select value={roster} onChange={(event) => setRoster(event.target.value as typeof roster)} className={inputClass}>
              <option value="ACTIVE">Active employees</option>
              <option value="ARCHIVED">Archived employees</option>
              <option value="ALL">All employees</option>
            </select>
          </label>
          <label>
            <span className={labelClass}>Performance</span>
            <select value={performance} onChange={(event) => setPerformance(event.target.value)} className={inputClass}>
              <option value="ALL">All performance</option>
              <option value="NEEDS_ATTENTION">Needs attention · under 50%</option>
              <option value="ON_TRACK">On track · 50–79%</option>
              <option value="STRONG">Strong · 80% and above</option>
              <option value="NO_TASKS">No tasks in period</option>
            </select>
          </label>
          <label>
            <span className={labelClass}>Sort by</span>
            <select value={sort} onChange={(event) => setSort(event.target.value)} className={inputClass}>
              <option value="NAME">Employee name</option>
              <option value="COMPLETION_LOW">Lowest completion</option>
              <option value="COMPLETION_HIGH">Highest completion</option>
              <option value="TASKS">Most tasks</option>
            </select>
          </label>
        </div>
      </section>

      <section aria-label="Employee scorecards">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-black">Employee performance</h2>
          <p aria-live="polite" className="text-sm font-semibold text-ink/70">
            Showing {scorecards.length} of {employees.length} employees · {fromDate} to {today}
          </p>
        </div>
        {employees.length === 0 ? (
          <div className="border-[3px] border-ink bg-white p-5">
            <PageEmptyState title="No employee scorecards" description="Add employees to the roster before reviewing completion." href="/admin/employees" actionLabel="Open employee roster" />
          </div>
        ) : scorecards.length === 0 ? (
          <div className="border-[3px] border-ink bg-white p-6 text-center shadow-[3px_3px_0_0_var(--ink)]">
            <h3 className="font-black">No matching employees</h3>
            <p className="mt-1 text-sm text-ink/70">Try a different search or clear one or more filters.</p>
            <button type="button" onClick={resetFilters} className="neo-press mt-4 border-[3px] border-ink bg-electric-lime px-4 py-2 text-xs font-black uppercase text-ink">Clear filters</button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {scorecards.map((employee) => {
              const band = completionBand(employee);
              const bandLabel = band === "NO_TASKS" ? "No tasks" : band === "NEEDS_ATTENTION" ? "Needs attention" : band === "ON_TRACK" ? "On track" : "Strong";
              const bandColor = band === "NO_TASKS" ? "bg-paper" : band === "NEEDS_ATTENTION" ? "bg-hot-pink" : band === "ON_TRACK" ? "bg-sun-yellow" : "bg-brand-green";
              return (
                <article key={employee.id} className="relative h-[560px] min-w-0 overflow-hidden rounded-[1.2rem] border border-brand-navy/20 bg-white shadow-[0_8px_24px_rgba(22,48,92,0.14)] sm:h-[480px] md:h-[560px] lg:h-[448px]">
                  <div className="absolute inset-x-0 top-0 h-[41%] overflow-hidden bg-brand-navy px-4 pt-6 text-white">
                    <span aria-hidden="true" className="absolute left-1/2 top-3 h-2 w-14 -translate-x-1/2 rounded-full bg-white/90 shadow-inner" />
                    <span aria-hidden="true" className="absolute -right-12 -top-16 h-52 w-52 rounded-full border-[20px] border-white/10" />
                    <span aria-hidden="true" className="absolute -bottom-20 -left-12 h-44 w-44 rounded-full border-[16px] border-white/5" />
                    <div className="relative flex items-center gap-2.5">
                      <Image src="/swift-logo.png" alt="" width={256} height={256} sizes="48px" className="h-12 w-12 shrink-0 rounded-full border-2 border-white/80 object-cover" />
                      <div className="min-w-0">
                        <p className="text-[13px] font-black uppercase leading-tight tracking-wide lg:text-[11px] xl:text-[13px]">Swift Strips India</p>
                        <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-white/75">Private Limited</p>
                      </div>
                    </div>
                    <div className="relative mt-2 border-t border-white/30 pt-2">
                      <p className="text-[9px] font-medium uppercase tracking-[0.2em] text-white/70">A company of SLTT Group</p>
                    </div>
                  </div>

                  <div aria-hidden="true" className="absolute left-1/2 top-[20%] z-10 flex aspect-[0.86] w-[30%] -translate-x-1/2 items-center justify-center overflow-hidden rounded-[1.1rem] border-[5px] border-white bg-[#f4f2eb] shadow-[0_8px_20px_rgba(10,10,10,0.2)] lg:w-[32%] xl:w-[30%]">
                    <svg viewBox="0 0 120 150" className="h-full w-full p-3">
                      <circle cx="60" cy="43" r="25" fill="#16305c" />
                      <path d="M17 139c2-32 18-51 43-51s41 19 43 51v5H17z" fill="#16305c" />
                      <path d="m47 91 13 17 13-17-5-7H52z" fill="#fff4d6" />
                      <path d="m47 108 13 18 13-18-13-8z" fill="#ff5c1a" />
                    </svg>
                  </div>

                  <div className="absolute inset-x-0 top-[47%] bottom-[8%] z-20 flex flex-col items-center px-3 text-center">
                    <h3 title={employee.name} className="line-clamp-2 min-h-9 w-full shrink-0 break-words text-base font-black uppercase leading-[1.125rem] text-brand-navy">
                      {employee.name}
                    </h3>
                    <p title={employee.designation} className="mt-0.5 max-w-full shrink-0 truncate text-xs font-semibold leading-3.5 text-ink/80">
                      {employee.designation}
                    </p>
                    <p title={employee.department} className="mt-0.5 max-w-full shrink-0 truncate text-[9px] font-black uppercase leading-3 tracking-[0.16em] text-ink/55">
                      {employee.department}
                    </p>
                    <span aria-hidden="true" className="mt-1 block h-[3px] w-12 shrink-0 rounded-full bg-brand-saffron" />

                    <div className="mt-1 w-full shrink-0">
                      <p className="text-[9px] font-black uppercase leading-3 tracking-[0.1em] text-ink/60">Completion score · out of 100</p>
                      <div className="mt-0.5 flex items-center justify-center gap-2">
                        <p className="text-[2.5rem] font-black leading-none text-brand-navy">{employee.completion}<span className="text-xl">%</span></p>
                        <span className={`shrink-0 rounded-full border border-brand-navy/15 px-2 py-0.5 text-[9px] font-black ${bandColor}`}>{bandLabel}</span>
                      </div>
                    </div>

                    <div
                      role="progressbar"
                      aria-label={`${employee.name}: ${employee.done} of ${employee.total} tasks complete`}
                      aria-valuemin={0}
                      aria-valuemax={employee.total || 1}
                      aria-valuenow={employee.done}
                      className="mt-1.5 h-1.5 w-full shrink-0 overflow-hidden rounded-full bg-brand-navy/10"
                    >
                      <span className="block h-full rounded-full bg-brand-green transition-[width]" style={{ width: `${employee.completion}%` }} />
                    </div>

                    <div className="mt-auto grid w-full shrink-0 grid-cols-3 divide-x divide-brand-navy/20 border-y border-brand-navy/10 py-0.5 text-center">
                      <div className="px-0.5">
                        <p className="text-[8px] font-black uppercase leading-3 tracking-[0.08em] text-ink/60">Done / total</p>
                        <p className="text-sm font-black leading-4 text-brand-navy">{employee.done}<span className="text-[10px] font-bold text-ink/60"> / {employee.total}</span></p>
                      </div>
                      <div className="px-0.5">
                        <p className="text-[8px] font-black uppercase leading-3 tracking-[0.08em] text-ink/60">Pending</p>
                        <p className="text-sm font-black leading-4 text-brand-navy">{employee.pending}</p>
                      </div>
                      <div className="px-0.5">
                        <p className="text-[8px] font-black uppercase leading-3 tracking-[0.08em] text-ink/60">Not done</p>
                        <p className="text-sm font-black leading-4 text-red-800">{employee.notDone}</p>
                      </div>
                    </div>
                  </div>

                  <div className="absolute inset-x-0 bottom-0 flex h-[8%] items-center justify-between bg-brand-navy px-4 text-white">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full border-2 border-white/20 ${employee.active ? "bg-brand-green" : "bg-paper"}`} />
                      <p className="truncate text-[9px] font-black uppercase tracking-[0.2em]">{employee.active ? "Active employee" : "Archived employee"}</p>
                    </div>
                    <span aria-hidden="true" className="ml-2 flex h-6 shrink-0 items-center gap-1">
                      <span className="h-5 w-1.5 -skew-x-12 bg-brand-saffron" />
                      <span className="h-5 w-1.5 -skew-x-12 bg-white" />
                      <span className="h-5 w-1.5 -skew-x-12 bg-brand-green" />
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
