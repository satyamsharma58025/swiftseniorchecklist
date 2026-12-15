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

const fieldClass = "neo-border min-h-11 w-full bg-paper px-3 py-2.5 text-sm text-ink outline-none focus:shadow-[4px_4px_0_0_var(--ink)]";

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
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(inactiveOnly ? "INACTIVE" : "ACTIVE");
  const [cadenceFilter, setCadenceFilter] = useState("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addingEmployee, setAddingEmployee] = useState<TaskManagementEmployee | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const tasks = initialTasks;
  const groups = useMemo(() => groupTasksByEmployee(employees, tasks), [employees, tasks]);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const isDefaultActiveView = !normalizedQuery && statusFilter === "ACTIVE" && cadenceFilter === "ALL";
  const visibleGroups = groups.flatMap((group) => {
    const employeeMatches = normalizedQuery.length > 0 && [
      group.employee.name,
      group.employee.designation,
      group.employee.department,
    ].some((value) => value.toLocaleLowerCase().includes(normalizedQuery));

    const visibleTasks = group.tasks.filter((task) => {
      const matchesStatus = statusFilter === "ALL"
        || (statusFilter === "ACTIVE" ? task.active : !task.active);
      const matchesCadence = cadenceFilter === "ALL" || task.cadence === cadenceFilter;
      return matchesStatus && matchesCadence && (employeeMatches || matchesSearch(task, normalizedQuery));
    });

    const activeTaskCount = group.tasks.filter((task) => task.active).length;
    const inactiveTaskCount = group.tasks.length - activeTaskCount;
    const keepEmployeeCard = isDefaultActiveView && group.employee.active;
    return visibleTasks.length || keepEmployeeCard
      ? [{
          ...group,
          tasks: visibleTasks,
          totalTasks: group.tasks.length,
          activeTaskCount,
          inactiveTaskCount,
        }]
      : [];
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

  function clearFilters() {
    setQuery("");
    setStatusFilter("ACTIVE");
    setCadenceFilter("ALL");
  }

  return (
    <section className="space-y-5" aria-label="Task Master employee cards">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="neo-border flex items-center gap-3 bg-white p-4 neo-shadow-sm">
          <span className="neo-border flex h-11 w-11 items-center justify-center bg-paper text-brand-navy">
            <Users aria-hidden="true" size={20} />
          </span>
          <div>
            <p className="text-xs font-bold text-ink/65">Active employees</p>
            <p className="mt-0.5 text-2xl font-black">{groups.filter((group) => group.employee.active).length}</p>
          </div>
        </div>
        <div className="neo-border flex items-center gap-3 bg-brand-green p-4 neo-shadow-sm">
          <span className="neo-border flex h-11 w-11 items-center justify-center bg-white text-ink">
            <CheckCircle2 aria-hidden="true" size={20} />
          </span>
          <div>
            <p className="text-xs font-bold text-ink/70">Active tasks</p>
            <p className="mt-0.5 text-2xl font-black text-ink">{totalActive}</p>
          </div>
        </div>
        <div className="neo-border flex items-center gap-3 bg-paper p-4 neo-shadow-sm">
          <span className="neo-border flex h-11 w-11 items-center justify-center bg-white text-ink/65">
            <span className="h-3 w-3 border-2 border-current" />
          </span>
          <div>
            <p className="text-xs font-bold text-ink/65">Inactive tasks</p>
            <p className="mt-0.5 text-2xl font-black">{totalInactive}</p>
          </div>
        </div>
      </div>

      <div className="neo-border bg-white p-4 neo-shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <label className="min-w-0 flex-1 text-[10px] font-black uppercase tracking-[0.16em]">
            <span className="flex items-center gap-2 text-ink/75">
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
          <label className="text-[10px] font-black uppercase tracking-[0.16em]">
            Status
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)} className={`${fieldClass} mt-2 block w-full`}>
              <option value="ALL">All task statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </label>
          <label className="text-[10px] font-black uppercase tracking-[0.16em]">
            Cadence
            <select value={cadenceFilter} onChange={(event) => setCadenceFilter(event.target.value)} className={`${fieldClass} mt-2 block w-full`}>
              <option value="ALL">All cadences</option>
              {["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"].map((cadence) => (
                <option key={cadence} value={cadence}>{cadenceLabel(cadence as TaskManagementTask["cadence"])}</option>
              ))}
            </select>
          </label>
          {(query || statusFilter !== "ACTIVE" || cadenceFilter !== "ALL") ? (
            <button type="button" onClick={clearFilters} className="neo-press neo-border bg-white px-3 py-2 text-xs font-black uppercase">
              Clear filters
            </button>
          ) : null}
        </div>
      </div>

      {canWrite && selectedVisibleIds.length ? (
        <div className="sticky top-2 z-20 border-[3px] border-ink bg-white p-3 neo-shadow-md">
          <TaskBulkActions selectedIds={selectedVisibleIds} tasks={bulkTasks} />
        </div>
      ) : null}

      {notice ? (
        <div role="status" className="flex items-start justify-between gap-3 border-[3px] border-ink bg-brand-green px-4 py-3 text-sm font-semibold text-ink">
          <p>{notice}</p>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss task update message" className="font-black">×</button>
        </div>
      ) : null}

      {visibleGroups.length ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {visibleGroups.map((group) => {
            const isOpen = openGroups.has(group.employee.id) || Boolean(normalizedQuery);
            const highCount = group.tasks.filter((task) => task.priority === "HIGH").length;
            return (
              <article key={group.employee.id} className="group min-w-0 border-[3px] border-ink bg-white neo-shadow-sm transition-transform hover:-translate-y-0.5">
                <header className="relative border-b-[3px] border-ink bg-sun-yellow p-4 pt-5 text-ink">
                  <span className="absolute inset-x-0 top-0 h-1.5 bg-brand-saffron" />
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
                      className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="neo-border flex h-12 w-12 shrink-0 items-center justify-center bg-white text-lg font-black text-ink neo-shadow-sm">
                        {group.employee.name.trim().charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="brand-display block truncate text-xl">{group.employee.name}</span>
                        <span className="mt-1 block truncate text-xs font-semibold text-ink/70">
                          {[group.employee.designation, group.employee.department].filter(Boolean).join(" · ") || "Employee"}
                        </span>
                      </span>
                      <ChevronDown aria-hidden="true" size={19} className={`shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                    </button>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className={`sticker ${group.employee.active ? "bg-brand-green" : "bg-paper"}`}>
                      {group.employee.active ? "Active employee" : "Archived"}
                    </span>
                    <span className="sticker bg-white">
                      {group.tasks.length} {statusFilter === "ACTIVE" ? "active" : statusFilter === "INACTIVE" ? "inactive" : "shown"}
                    </span>
                    {highCount > 0 ? (
                      <span className="sticker bg-hot-pink">
                        {highCount} high priority
                      </span>
                    ) : null}
                    {canWrite && group.employee.active ? (
                      <button
                        type="button"
                        onClick={() => setAddingEmployee(group.employee)}
                        className="neo-press neo-border ml-auto inline-flex items-center gap-1.5 bg-brand-green px-3 py-2 text-xs font-black uppercase"
                      >
                        <Plus aria-hidden="true" size={16} />
                        Add task
                      </button>
                    ) : null}
                  </div>

                  <div className="mt-3 flex items-center gap-4 border-t border-ink/20 pt-3 text-xs font-semibold text-ink/70">
                    <span><strong className="text-ink">{group.activeTaskCount}</strong> active</span>
                    <span><strong className="text-ink">{group.inactiveTaskCount}</strong> inactive</span>
                    <span><strong className="text-ink">{group.totalTasks}</strong> total</span>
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
                        <div key={task.id} className={`border-l-4 px-4 py-4 transition-colors ${selectedIds.includes(task.id) ? "border-brand-saffron bg-sun-yellow/20" : "border-transparent hover:bg-paper"}`}>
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
                                <span className="border-2 border-ink bg-paper px-2 py-1 font-mono text-xs font-black text-ink">{task.taskCode}</span>
                                <span className={`sticker ${task.active && task.employeeActive ? "bg-brand-green" : "bg-paper"}`}>
                                  {task.active && task.employeeActive ? "Active" : task.employeeActive ? "Inactive" : "Employee archived"}
                                </span>
                                <span className={`sticker ${task.priority === "HIGH" ? "bg-hot-pink" : task.priority === "MEDIUM" ? "bg-sun-yellow" : "bg-paper"}`}>
                                  {task.priority}
                                </span>
                                {task.oneOff ? <span className="sticker bg-brand-saffron text-white">One-off</span> : null}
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
                                <p className="mt-2 flex items-center gap-1.5 border-l-4 border-brand-navy bg-paper px-2 py-1.5 text-xs font-semibold text-brand-navy">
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
                                    className="neo-press neo-border bg-paper px-3 py-2 text-[10px] font-black uppercase"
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
                      <div className="bg-white p-5 text-sm text-ink/70">
                        {group.totalTasks
                          ? "No tasks match the selected filters. Change status or cadence to see other tasks."
                          : "No tasks assigned yet. Add the first task from this employee card."}
                      </div>
                    )}
                  </div>
                ) : (
                    <div className="border-t-[3px] border-ink bg-white p-3">
                      {group.tasks.slice(0, 2).map((task) => (
                        <p key={task.id} className="truncate border-b border-ink/10 px-1 py-2 text-xs">
                          <span className="font-black">{task.taskCode}</span>
                          <span className="mx-2 text-ink/35">/</span>
                          <span>{task.taskDescription}</span>
                        </p>
                      ))}
                      <div className="flex items-center justify-between gap-3 pt-2">
                        <span className="text-xs font-semibold text-ink/65">
                          {group.tasks.length ? `${group.tasks.length} active task${group.tasks.length === 1 ? "" : "s"} shown` : `${group.inactiveTaskCount} inactive task${group.inactiveTaskCount === 1 ? "" : "s"}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setOpenGroups((current) => new Set(current).add(group.employee.id))}
                          className="neo-press neo-border bg-paper px-3 py-1.5 text-[10px] font-black uppercase"
                        >
                          View tasks
                        </button>
                      </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="border-[3px] border-dashed border-ink/40 bg-white px-6 py-12 text-center">
          <span className="neo-border mx-auto flex h-12 w-12 items-center justify-center bg-paper text-brand-navy">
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
