"use client";

import { useState } from "react";

import { DataTable } from "@/components/ui/DataTable";
import { Tabs } from "@/components/ui/Tabs";

type Task = { id: string; taskCode: string; taskDescription: string; cadence: string; active: boolean };
type Checklist = { id: string; checklistCode: string; date: string; status: string; taskDescription: string };
type Dispatch = { id: string; date: string; slot: string; status: string; phone: string };
type Reassignment = { id: string; effectiveDate: string; reason: string; previousEmployeeId: string; newEmployeeId: string };

export function EmployeeProfileTabs({
  tasks,
  checklist,
  dispatch,
  reassignments,
}: {
  tasks: Task[];
  checklist: Checklist[];
  dispatch: Dispatch[];
  reassignments: Reassignment[];
}) {
  const [active, setActive] = useState("tasks");
  return (
    <div className="space-y-5">
      <Tabs active={active} onChange={setActive} tabs={[
        { key: "tasks", label: "Tasks" },
        { key: "checklist", label: "Checklist history" },
        { key: "dispatch", label: "WhatsApp / Dispatch" },
        { key: "reassignments", label: "Reassignments" },
      ]} />
      {active === "tasks" ? (
        <DataTable columns={[{ key: "code", label: "Code" }, { key: "task", label: "Task" }, { key: "cadence", label: "Cadence" }, { key: "status", label: "Status" }]} rows={tasks.map((task) => ({ id: task.id, searchText: `${task.taskCode} ${task.taskDescription}`, cells: [task.taskCode, task.taskDescription, task.cadence, task.active ? "Active" : "Inactive"] }))} empty={<p>No tasks.</p>} />
      ) : active === "checklist" ? (
        <DataTable columns={[{ key: "code", label: "Code" }, { key: "date", label: "Date" }, { key: "task", label: "Task" }, { key: "status", label: "Status" }]} rows={checklist.map((item) => ({ id: item.id, searchText: `${item.checklistCode} ${item.taskDescription}`, cells: [item.checklistCode, item.date, item.taskDescription, item.status] }))} empty={<p>No checklist history.</p>} />
      ) : active === "dispatch" ? (
        <DataTable columns={[{ key: "date", label: "Date" }, { key: "slot", label: "Slot" }, { key: "status", label: "Status" }, { key: "phone", label: "Phone" }]} rows={dispatch.map((item) => ({ id: item.id, searchText: `${item.slot} ${item.status}`, cells: [item.date, item.slot, item.status, item.phone] }))} empty={<p>No dispatch history.</p>} />
      ) : (
        <DataTable columns={[{ key: "date", label: "Effective date" }, { key: "reason", label: "Reason" }]} rows={reassignments.map((item) => ({ id: item.id, searchText: item.reason, cells: [item.effectiveDate, item.reason] }))} empty={<p>No reassignments.</p>} />
      )}
    </div>
  );
}
