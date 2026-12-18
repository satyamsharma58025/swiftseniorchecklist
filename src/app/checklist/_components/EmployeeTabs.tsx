"use client";

import { useEffect, useState } from "react";

import { ChecklistPanel, type ChecklistTaskRow } from "@/app/checklist/_components/ChecklistPanel";
import { Drawer } from "@/components/ui/Drawer";

export type EmployeeSummary = {
  id: string;
  name: string;
  designation?: string | null;
  total: number;
  done: number;
  pending: number;
  notDone: number;
  escalated: number;
};

export function tasksForEmployee(
  items: ChecklistTaskRow[],
  employees: EmployeeSummary[],
  employeeId?: string,
) {
  if (employeeId === "all") return items;
  const employee = employees.find((candidate) => candidate.id === employeeId) ?? employees[0];
  return items.filter((item) => item.employeeName === employee?.name);
}

export function EmployeeTabs({
  date,
  employees,
  selectedEmployeeId,
  allSummary,
  items,
}: {
  date: string;
  employees: EmployeeSummary[];
  selectedEmployeeId?: string;
  allSummary?: { total: number; done: number; pending: number; notDone: number };
  items: ChecklistTaskRow[];
}) {
  const [activeId, setActiveId] = useState(selectedEmployeeId ?? employees[0]?.id);
  const [isTaskPanelOpen, setIsTaskPanelOpen] = useState(false);

  useEffect(() => {
    const syncSelectionFromUrl = () => {
      const requestedId = new URLSearchParams(window.location.search).get("employeeId");
      setActiveId(requestedId ?? employees[0]?.id);
      setIsTaskPanelOpen(Boolean(requestedId));
    };
    syncSelectionFromUrl();
    window.addEventListener("popstate", syncSelectionFromUrl);
    return () => window.removeEventListener("popstate", syncSelectionFromUrl);
  }, [employees]);

  useEffect(() => {
    if (!isTaskPanelOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsTaskPanelOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isTaskPanelOpen]);

  const selectedEmployee = employees.find((employee) => employee.id === activeId) ?? employees[0];
  const isAll = activeId === "all";
  const displayedRows = tasksForEmployee(items, employees, activeId);

  function selectEmployee(employeeId: string) {
    setActiveId(employeeId);
    setIsTaskPanelOpen(true);
    const url = new URL(window.location.href);
    url.searchParams.set("employeeId", employeeId);
    url.hash = "";
    window.history.pushState(null, "", url);
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => selectEmployee("all")}
          aria-current={activeId === "all" ? "page" : undefined}
          aria-controls="employee-checklist"
          aria-expanded={isTaskPanelOpen && activeId === "all"}
          className={[
            "neo-press flex min-w-0 flex-col justify-between gap-4 border-[3px] border-ink p-3 text-left",
            activeId === "all" ? "bg-ink text-paper neo-shadow-sm" : "bg-cyber-cyan text-ink",
          ].join(" ")}
        >
          <span className="flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-sm font-black">All employees</span>
              <span className={`mt-1 block text-xs ${activeId === "all" ? "text-paper/75" : "text-ink/70"}`}>
                View the complete checklist
              </span>
            </span>
            {allSummary ? (
              <span className="shrink-0 border-[2px] border-ink bg-white px-2 py-1 text-xs font-black text-ink">
                {allSummary.done}/{allSummary.total}
              </span>
            ) : null}
          </span>
          {allSummary ? (
            <>
              <span
                role="progressbar"
                aria-label={`${allSummary.done} of ${allSummary.total} tasks complete`}
                aria-valuemin={0}
                aria-valuemax={allSummary.total || 1}
                aria-valuenow={allSummary.done}
                className={`block h-2 border border-ink ${activeId === "all" ? "bg-white/20" : "bg-white"}`}
              >
                <span
                  className={`block h-full ${activeId === "all" ? "bg-electric-lime" : "bg-brand-green"}`}
                  style={{ width: `${allSummary.total ? (allSummary.done / allSummary.total) * 100 : 0}%` }}
                />
              </span>
              <span className={`-mt-3 text-xs font-bold ${activeId === "all" ? "text-paper/75" : "text-ink/70"}`}>
                {allSummary.pending + allSummary.notDone} tasks still open
              </span>
            </>
          ) : null}
        </button>

        {employees.map((employee) => {
          const isActive = employee.id === activeId;
          const progress = employee.total ? (employee.done / employee.total) * 100 : 0;

          return (
            <button
              type="button"
              key={employee.id}
              onClick={() => selectEmployee(employee.id)}
              aria-current={isActive ? "page" : undefined}
              aria-controls="employee-checklist"
              aria-expanded={isTaskPanelOpen && isActive}
              className={[
                "neo-press flex min-w-0 flex-col justify-between gap-4 border-[3px] border-ink p-3 text-left",
                isActive ? "bg-ink text-paper neo-shadow-sm" : "bg-white text-ink hover:bg-paper",
              ].join(" ")}
            >
              <span className="flex min-w-0 items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block break-words text-sm font-black">{employee.name}</span>
                  <span className={`mt-1 block truncate text-xs ${isActive ? "text-paper/75" : "text-ink/70"}`}>
                    {employee.designation || "Employee"}
                  </span>
                </span>
                <span className="shrink-0 border-[2px] border-ink bg-white px-2 py-1 text-xs font-black text-ink">
                  {employee.done}/{employee.total}
                </span>
              </span>
              <span
                role="progressbar"
                aria-label={`${employee.done} of ${employee.total} tasks complete`}
                aria-valuemin={0}
                aria-valuemax={employee.total || 1}
                aria-valuenow={employee.done}
                className={`block h-2 border border-ink ${isActive ? "bg-white/20" : "bg-paper"}`}
              >
                <span
                  className={`block h-full ${isActive ? "bg-electric-lime" : "bg-brand-green"}`}
                  style={{ width: `${progress}%` }}
                />
              </span>
              <span className={`-mt-3 text-xs font-bold ${isActive ? "text-paper/75" : "text-ink/70"}`}>
                {employee.pending + employee.notDone} tasks still open
              </span>
            </button>
          );
        })}
      </div>

      <Drawer
        open={isTaskPanelOpen}
        size="wide"
        title={isAll ? "All Employees" : selectedEmployee?.name ?? "Employee"}
        onClose={() => setIsTaskPanelOpen(false)}
      >
        <div id="employee-checklist" className="checklist-drawer-content neo-border bg-white p-4 md:p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.28em] text-ink/70">
                {isAll ? "All Floor Tasks" : "Employee"}
              </p>
              <p className="mt-1 text-sm text-ink/75">
                {isAll ? `${employees.length} employees with assigned tasks` : selectedEmployee?.designation}
              </p>
            </div>
            <span className="sticker bg-electric-lime text-ink">{displayedRows.length} tasks</span>
          </div>

          <ChecklistPanel
            key={displayedRows.map((row) => `${row.id}:${row.updatedAt ?? ""}`).join("|")}
            employeeName={isAll ? "All Employees" : selectedEmployee?.name ?? "Employee"}
            checklistDate={date}
            emptyHref={`/queue/${date}`}
            items={displayedRows}
          />
        </div>
      </Drawer>
    </>
  );
}
