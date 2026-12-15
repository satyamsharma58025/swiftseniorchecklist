"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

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

const fieldClass = "neo-border bg-white px-3 py-2 text-sm text-ink outline-none focus:shadow-[3px_3px_0_0_var(--ink)]";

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
        <div className="neo-border bg-white p-4">
          <p className="text-[10px] font-black uppercase tracking-[0.16em] text-ink/60">Employees</p>
          <p className="mt-1 brand-display text-3xl">{groups.filter((group) => group.employee.active).length}</p>
        </div>
        <div className="neo-border bg-brand-green p-4">
          <p className="text-[10px] font-black uppercase tracking-[0.16em] text-ink/70">Active tasks</p>
          <p className="mt-1 brand-display text-3xl">{totalActive}</p>
        </div>
        <div className="neo-border bg-sun-yellow p-4">
          <p className="text-[10px] font-black uppercase tracking-[0.16em] text-ink/70">Inactive tasks</p>
          <p className="mt-1 brand-display text-3xl">{totalInactive}</p>
        </div>
      </div>

      <div className="neo-border bg-paper p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <label className="min-w-0 flex-1 text-[10px] font-black uppercase tracking-[0.16em]">
            Search employee, task ID, or description
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Try a task description or employee name"
              className={`${fieldClass} mt-2 w-full`}
            />
          </label>
          <label className="text-[10px] font-black uppercase tracking-[0.16em]">
            Task status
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
          {(query || statusFilter !== "ALL" || cadenceFilter !== "ALL") ? (
            <button type="button" onClick={() => { setQuery(""); setStatusFilter("ALL"); setCadenceFilter("ALL"); }} className="neo-border bg-white px-3 py-2 text-xs font-black uppercase">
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
        <div role="status" className="flex items-start justify-between gap-3 border-[3px] border-ink bg-brand-green px-4 py-3 text-sm font-semibold">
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
              <article key={group.employee.id} className="min-w-0 border-[3px] border-ink bg-white neo-shadow-md">
                <header className="flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-ink bg-cyber-cyan p-4">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenGroups((current) => {
                      const next = new Set(current);
                      if (next.has(group.employee.id)) next.delete(group.employee.id);
                      else next.add(group.employee.id);
                      return next;
                    })}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate brand-display text-xl">{group.employee.name}</span>
                    <span className="mt-1 block text-xs font-semibold text-ink/70">
                      {[group.employee.designation, group.employee.department].filter(Boolean).join(" · ") || "Employee"}
                    </span>
                  </button>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <span className={`sticker ${group.employee.active ? "bg-brand-green" : "bg-paper"}`}>
                      {group.employee.active ? "Active employee" : "Archived"}
                    </span>
                    <span className="sticker bg-white">
                      {hasFilters ? `${group.tasks.length} matching` : `${group.totalTasks} task${group.totalTasks === 1 ? "" : "s"}`}
                    </span>
                    {canWrite && group.employee.active ? (
                      <button
                        type="button"
                        onClick={() => setAddingEmployee(group.employee)}
                        className="neo-press neo-border bg-sun-yellow px-3 py-2 text-[10px] font-black uppercase tracking-[0.12em]"
                      >
                        Add task
                      </button>
                    ) : null}
                  </div>
                  <p className="w-full text-xs font-bold">
                    {activeCount} active · {group.tasks.length - activeCount} inactive
                    {hasFilters ? ` of ${group.totalTasks} tasks` : ""}
                    {highCount ? ` · ${highCount} high priority` : ""}
                  </p>
                </header>

                {isOpen ? (
                  <div className="divide-y-[2px] divide-ink/15">
                    {group.tasks.length ? group.tasks.map((task) => {
                      const reason = task.active ? null : deriveInactiveTaskReason({
                        employeeActive: task.employeeActive,
                        cadence: task.cadence,
                        scheduleDetail: task.scheduleDetail,
                        description: task.taskDescription,
                        hasPause: task.hasPause,
                      });
                      return (
                        <div key={task.id} className="p-4">
                          <div className="flex flex-wrap items-start gap-3">
                            {canWrite && !task.oneOff ? (
                              <input
                                type="checkbox"
                                aria-label={`Select ${task.taskCode}`}
                                checked={selectedIds.includes(task.id)}
                                onChange={() => toggleSelected(task.id)}
                                className="mt-1 h-5 w-5 shrink-0 accent-[var(--ink)]"
                              />
                            ) : null}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-black">{task.taskCode}</span>
                                <span className={`sticker ${task.active && task.employeeActive ? "bg-brand-green" : "bg-paper"}`}>
                                  {task.active && task.employeeActive ? "Active" : task.employeeActive ? "Inactive" : "Employee archived"}
                                </span>
                                <span className="sticker bg-sun-yellow">{task.priority}</span>
                                {task.oneOff ? <span className="sticker bg-cyber-cyan">One-off</span> : null}
                              </div>
                              <p className="mt-2 text-sm font-semibold leading-relaxed">{task.taskDescription}</p>
                              <p className="mt-1 text-xs text-ink/65">
                                {cadenceLabel(task.cadence)}{task.scheduleDetail ? ` · ${task.scheduleDetail}` : ""}
                                {task.category ? ` · ${task.category}` : ""}
                              </p>
                              {task.assignedEmployeeId !== task.employeeId ? (
                                <p className="mt-2 text-xs font-semibold text-ink/70">Task master owner: {task.employeeName}</p>
                              ) : null}
                              {task.nextAssignedEmployeeName && task.nextAssignedDate ? (
                                <p className="mt-1 text-xs font-semibold text-blue-900">
                                  Scheduled to move to {task.nextAssignedEmployeeName} on {task.nextAssignedDate}
                                </p>
                              ) : null}
                              {reason ? <p className="mt-1 text-xs text-ink/65">{reason}</p> : null}
                            </div>
                            {canWrite ? (
                              <div className="flex shrink-0 items-center gap-2">
                                {!task.oneOff ? (
                                  <button
                                    type="button"
                                    onClick={() => setEditingId((current) => current === task.id ? null : task.id)}
                                    className="neo-border bg-paper px-3 py-2 text-[10px] font-black uppercase"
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
                  <div className="flex items-center justify-between gap-3 p-4 text-xs font-semibold text-ink/65">
                    <span>{activeCount} active · {group.tasks.length - activeCount} inactive</span>
                    <span>Open card to manage tasks</span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="border-[3px] border-dashed border-ink/40 bg-white p-8 text-center">
          <h2 className="brand-display text-xl">No tasks match these filters</h2>
          <p className="mt-2 text-sm text-ink/70">Try another employee, description, status, or cadence.</p>
        </div>
      )}

      {addingEmployee ? (
        <TaskForm key={addingEmployee.id} employee={addingEmployee} onCancel={() => setAddingEmployee(null)} />
      ) : null}
    </section>
  );
}
