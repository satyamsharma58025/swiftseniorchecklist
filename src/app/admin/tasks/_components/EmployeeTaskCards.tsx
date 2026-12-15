"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, CheckCircle2, ChevronDown, Plus, Search, Users } from "lucide-react";

import { DeleteTaskButton } from "@/app/admin/tasks/_components/DeleteTaskButton";
import { TaskBulkActions } from "@/app/admin/tasks/_components/TaskBulkActions";
import { TaskForm } from "@/app/admin/tasks/_components/TaskForm";
import { TaskEditForm } from "@/app/manager/tasks/_components/TaskEditForm";
import type { TaskRow } from "@/app/manager/tasks/_components/task-row";
import { deriveInactiveTaskReason } from "@/lib/domain/inactive-task-reason";
import {
  groupTasksByEmployee,
  type TaskManagementEmployee,
  type TaskManagementTask,
} from "./employee-task-groups";

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

const fieldClass = "min-h-11 rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm text-ink shadow-sm outline-none focus:border-brand-saffron focus:ring-2 focus:ring-brand-saffron/20";

function matchesSearch(task: TaskManagementTask, query: string): boolean {
  return [
    task.taskCode,
    task.taskDescription,
    task.employeeName,
    task.assignedEmployeeName,
    task.category ?? "",
    task.notes ?? "",
    task.cadence,
    task.priority,
  ].some((value) => value.toLocaleLowerCase().includes(query));
}

function cadenceLabel(cadence: TaskManagementTask["cadence"]): string {
  return cadence.charAt(0) + cadence.slice(1).toLowerCase();
}

export function EmployeeTaskCards({
  employees,
  initialTasks,
  canWrite,
  inactiveOnly,
  todayKey,
}: {
  employees: TaskManagementEmployee[];
  initialTasks: TaskManagementTask[];
  canWrite: boolean;
  inactiveOnly: boolean;
  todayKey: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(inactiveOnly ? "INACTIVE" : "ALL");
  const [cadenceFilter, setCadenceFilter] = useState("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addingEmployee, setAddingEmployee] = useState<TaskManagementEmployee | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const tasks = initialTasks;
  const groups = useMemo(() => groupTasksByEmployee(employees, tasks), [employees, tasks]);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const hasFilters = Boolean(normalizedQuery) || statusFilter !== "ALL" || cadenceFilter !== "ALL";
  const visibleGroups = groups.flatMap((group) => {
    const employeeMatches = normalizedQuery.length > 0 && [
      group.employee.name,
      group.employee.designation,
      group.employee.department,
    ].some((value) => value.toLocaleLowerCase().includes(normalizedQuery));

    if (group.tasks.length === 0) {
      return hasFilters ? [] : [{ ...group, totalTasks: 0 }];
    }

    const visibleTasks = group.tasks.filter((task) => {
      const matchesStatus = statusFilter === "ALL"
        || (statusFilter === "ACTIVE" ? task.active : !task.active);
      const matchesCadence = cadenceFilter === "ALL" || task.cadence === cadenceFilter;
      return matchesStatus && matchesCadence && (employeeMatches || matchesSearch(task, normalizedQuery));
    });

    return visibleTasks.length ? [{ ...group, tasks: visibleTasks, totalTasks: group.tasks.length }] : [];
  });
  const visibleTaskIds = visibleGroups.flatMap((group) => group.tasks.map((task) => task.id));
  const selectedVisibleIds = selectedIds.filter((id) => visibleTaskIds.includes(id));
  const bulkTasks = tasks.filter((task) => !task.oneOff);
  const totalActive = tasks.filter((task) => task.active).length;
  const totalInactive = tasks.length - totalActive;

  function toggleSelected(taskId: string) {
    setSelectedIds((current) => current.includes(taskId)
      ? current.filter((id) => id !== taskId)
      : [...current, taskId]);
  }

  function saveTask(_next: TaskRow, message: string) {
    setEditingId(null);
    setNotice(message);
    router.refresh();
  }

  return (
    <section className="space-y-5" aria-label="Task Master employee cards">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-2xl border border-ink/10 bg-white p-4 shadow-sm">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-paper text-brand-navy">
            <Users aria-hidden="true" size={20} />
          </span>
          <div>
            <p className="text-xs font-bold text-ink/65">Active employees</p>
            <p className="mt-0.5 text-2xl font-black">{groups.filter((group) => group.employee.active).length}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-900/10 bg-emerald-50 p-4 shadow-sm">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-green/20 text-emerald-900">
            <CheckCircle2 aria-hidden="true" size={20} />
          </span>
          <div>
            <p className="text-xs font-bold text-emerald-950/70">Active tasks</p>
            <p className="mt-0.5 text-2xl font-black text-emerald-950">{totalActive}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-ink/10 bg-[#f7f3ed] p-4 shadow-sm">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ink/5 text-ink/65">
            <span className="h-3 w-3 rounded-full border-2 border-current" />
          </span>
          <div>
            <p className="text-xs font-bold text-ink/65">Inactive tasks</p>
            <p className="mt-0.5 text-2xl font-black">{totalInactive}</p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-ink/10 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <label className="min-w-0 flex-1 text-xs font-bold text-ink/70">
            <span className="flex items-center gap-2">
              <Search aria-hidden="true" size={15} />
              Search employees and tasks
            </span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search task ID, description, or employee"
              className={`${fieldClass} mt-2 w-full`}
            />
          </label>
          <label className="text-xs font-bold text-ink/70">
            Status
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)} className={`${fieldClass} mt-2 block w-full`}>
              <option value="ALL">All task statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </label>
          <label className="text-xs font-bold text-ink/70">
            Cadence
            <select value={cadenceFilter} onChange={(event) => setCadenceFilter(event.target.value)} className={`${fieldClass} mt-2 block w-full`}>
              <option value="ALL">All cadences</option>
              {["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"].map((cadence) => (
                <option key={cadence} value={cadence}>{cadenceLabel(cadence as TaskManagementTask["cadence"])}</option>
              ))}
            </select>
          </label>
          {(query || statusFilter !== "ALL" || cadenceFilter !== "ALL") ? (
            <button type="button" onClick={() => { setQuery(""); setStatusFilter("ALL"); setCadenceFilter("ALL"); }} className="min-h-11 rounded-xl border border-ink/15 bg-paper px-4 py-2 text-xs font-bold text-ink hover:bg-sun-yellow">
              Clear filters
            </button>
          ) : null}
        </div>
      </div>

      {canWrite && selectedVisibleIds.length ? (
        <div className="sticky top-2 z-20 rounded-2xl border border-ink/15 bg-white p-3 shadow-[0_10px_28px_rgba(10,10,10,0.14)]">
          <TaskBulkActions selectedIds={selectedVisibleIds} tasks={bulkTasks} />
        </div>
      ) : null}

      {notice ? (
        <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-emerald-900/15 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950">
          <p>{notice}</p>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss task update message" className="font-black">×</button>
        </div>
      ) : null}

      {visibleGroups.length ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {visibleGroups.map((group) => {
            const isOpen = openGroups.has(group.employee.id) || Boolean(normalizedQuery);
            const activeCount = group.tasks.filter((task) => task.active).length;
            const highCount = group.tasks.filter((task) => task.priority === "HIGH").length;
            return (
              <article key={group.employee.id} className="group min-w-0 overflow-hidden rounded-2xl border border-ink/10 bg-white shadow-[0_8px_24px_rgba(10,10,10,0.07)] transition-all hover:-translate-y-0.5 hover:shadow-[0_14px_32px_rgba(10,10,10,0.12)]">
                <header className="relative bg-brand-navy px-4 pb-4 pt-5 text-paper">
                  <span className="absolute inset-x-0 top-0 h-1 bg-brand-saffron" />
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-label={`${isOpen ? "Collapse" : "Expand"} tasks for ${group.employee.name}`}
                      onClick={() => setOpenGroups((current) => {
                        const next = new Set(current);
                        if (next.has(group.employee.id)) next.delete(group.employee.id);
                        else next.add(group.employee.id);
                        return next;
                      })}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sun-yellow text-lg font-black text-ink shadow-sm">
                        {group.employee.name.trim().charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-extrabold text-white">{group.employee.name}</span>
                        <span className="mt-1 block truncate text-xs font-medium text-paper/75">
                          {[group.employee.designation, group.employee.department].filter(Boolean).join(" · ") || "Employee"}
                        </span>
                      </span>
                      <ChevronDown aria-hidden="true" size={19} className={`shrink-0 text-paper/70 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                    </button>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ${group.employee.active ? "bg-emerald-400/15 text-emerald-100" : "bg-white/10 text-paper/80"}`}>
                      <span className={`h-2 w-2 rounded-full ${group.employee.active ? "bg-emerald-400" : "bg-paper/50"}`} />
                      {group.employee.active ? "Active employee" : "Archived"}
                    </span>
                    <span className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-paper">
                      {hasFilters ? `${group.tasks.length} matching` : `${group.totalTasks} task${group.totalTasks === 1 ? "" : "s"}`}
                    </span>
                    {highCount > 0 ? (
                      <span className="rounded-full bg-hot-pink/15 px-3 py-1.5 text-xs font-semibold text-pink-100">
                        {highCount} high priority
                      </span>
                    ) : null}
                    {canWrite && group.employee.active ? (
                      <button
                        type="button"
                        onClick={() => setAddingEmployee(group.employee)}
                        className="ml-auto inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-sun-yellow px-3.5 py-2 text-xs font-extrabold text-ink shadow-sm transition hover:bg-white focus-visible:outline-white"
                      >
                        <Plus aria-hidden="true" size={16} />
                        Add task
                      </button>
                    ) : null}
                  </div>

                  <div className="mt-3 flex items-center gap-4 text-xs text-paper/75">
                    <span><strong className="text-white">{activeCount}</strong> active</span>
                    <span><strong className="text-white">{group.tasks.length - activeCount}</strong> inactive{hasFilters ? ` of ${group.totalTasks}` : ""}</span>
                  </div>
                </header>

                {isOpen ? (
                  <div className="divide-y divide-ink/5">
                    {group.tasks.length ? group.tasks.map((task) => {
                      const reason = task.active ? null : deriveInactiveTaskReason({
                        employeeActive: task.employeeActive,
                        cadence: task.cadence,
                        scheduleDetail: task.scheduleDetail,
                        description: task.taskDescription,
                        hasPause: task.hasPause,
                      });
                      return (
                        <div key={task.id} className={`border-l-4 px-4 py-4 transition-colors ${selectedIds.includes(task.id) ? "border-brand-saffron bg-sun-yellow/10" : "border-transparent hover:bg-paper/45"}`}>
                          <div className="flex flex-wrap items-start gap-3">
                            {canWrite && !task.oneOff ? (
                              <input
                                type="checkbox"
                                aria-label={`Select ${task.taskCode}`}
                                checked={selectedIds.includes(task.id)}
                                onChange={() => toggleSelected(task.id)}
                                className="mt-1 h-4 w-4 shrink-0 accent-brand-saffron"
                              />
                            ) : null}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-md bg-paper px-2 py-1 font-mono text-xs font-bold text-ink/80">{task.taskCode}</span>
                                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${task.active && task.employeeActive ? "bg-emerald-100 text-emerald-900" : "bg-ink/5 text-ink/65"}`}>
                                  {task.active && task.employeeActive ? "Active" : task.employeeActive ? "Inactive" : "Employee archived"}
                                </span>
                                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${task.priority === "HIGH" ? "bg-hot-pink/15 text-rose-900" : task.priority === "MEDIUM" ? "bg-sun-yellow/40 text-ink" : "bg-paper text-ink/70"}`}>
                                  {task.priority}
                                </span>
                                {task.oneOff ? <span className="rounded-full bg-brand-saffron/10 px-2.5 py-1 text-[11px] font-bold text-brand-saffron">One-off</span> : null}
                              </div>
                              <p className="mt-2.5 text-sm font-semibold leading-relaxed text-ink">{task.taskDescription}</p>
                              <p className="mt-1 text-xs text-ink/60">
                                {cadenceLabel(task.cadence)}{task.scheduleDetail ? ` · ${task.scheduleDetail}` : ""}
                                {task.category ? ` · ${task.category}` : ""}
                              </p>
                              {task.assignedEmployeeId !== task.employeeId ? (
                                <p className="mt-2 text-xs font-medium text-ink/70">Task master owner: {task.employeeName}</p>
                              ) : null}
                              {task.nextAssignedEmployeeName && task.nextAssignedDate ? (
                                <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-brand-navy">
                                  <ArrowRightLeft aria-hidden="true" size={14} />
                                  Scheduled to move to {task.nextAssignedEmployeeName} on {task.nextAssignedDate}
                                </p>
                              ) : null}
                              {reason ? <p className="mt-2 text-xs text-ink/60">{reason}</p> : null}
                            </div>
                            {canWrite ? (
                              <div className="flex shrink-0 items-center gap-2">
                                {!task.oneOff ? (
                                  <button
                                    type="button"
                                    onClick={() => setEditingId((current) => current === task.id ? null : task.id)}
                                    className="min-h-10 rounded-lg border border-ink/15 bg-white px-3 py-2 text-xs font-bold text-ink hover:border-brand-navy hover:bg-paper"
                                  >
                                    {editingId === task.id ? "Close editor" : "Edit"}
                                  </button>
                                ) : null}
                                <DeleteTaskButton taskId={task.id} taskCode={task.taskCode} taskDescription={task.taskDescription} />
                              </div>
                            ) : null}
                          </div>
                          {editingId === task.id ? (
                            <div className="mt-4">
                              <TaskEditForm
                                task={task}
                                todayKey={todayKey}
                                onCancel={() => setEditingId(null)}
                                onSaved={saveTask}
                              />
                            </div>
                          ) : null}
                        </div>
                      );
                    }) : (
                      <div className="p-5 text-sm text-ink/70">No tasks assigned yet. Add the first task from this employee card.</div>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs font-medium text-ink/55">
                    <span>{activeCount} active · {group.tasks.length - activeCount} inactive</span>
                    <span>Click to view tasks</span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-ink/20 bg-white px-6 py-12 text-center shadow-sm">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-paper text-brand-navy">
            <Search aria-hidden="true" size={20} />
          </span>
          <h2 className="mt-4 text-lg font-extrabold">No tasks match these filters</h2>
          <p className="mt-1 text-sm text-ink/60">Try another employee, description, status, or cadence.</p>
        </div>
      )}

      {addingEmployee ? (
        <TaskForm key={addingEmployee.id} employee={addingEmployee} onCancel={() => setAddingEmployee(null)} />
      ) : null}
    </section>
  );
}
