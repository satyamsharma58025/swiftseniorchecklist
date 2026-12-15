"use client";

import { DeleteTaskButton } from "@/app/admin/tasks/_components/DeleteTaskButton";
import { TaskBulkActions } from "@/app/admin/tasks/_components/TaskBulkActions";
import { DataTable } from "@/components/ui/DataTable";
import { deriveInactiveTaskReason } from "@/lib/domain/inactive-task-reason";

export type TaskMasterTableTask = {
  id: string;
  taskCode: string;
  employeeName: string;
  employeeActive: boolean;
  taskDescription: string;
  cadence: "DAILY" | "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";
  scheduleDetail: string | null;
  priority: "HIGH" | "MEDIUM" | "LOW";
  active: boolean;
  updatedAt: string;
  hasPause: boolean;
};

export function TaskMasterTable({
  tasks,
  canWrite,
  inactiveOnly,
}: {
  tasks: TaskMasterTableTask[];
  canWrite: boolean;
  inactiveOnly: boolean;
}) {
  return (
    <DataTable
      columns={[
        { key: "code", label: "Code", sortable: true },
        { key: "employee", label: "Employee", sortable: true },
        { key: "cadence", label: "Cadence", sortable: true },
        { key: "priority", label: "Priority", sortable: true },
        { key: "status", label: "Status" },
        { key: "inactiveReason", label: "Inactive because..." },
        { key: "actions", label: "Actions" },
      ]}
      rows={tasks.map((task) => {
        const reason = task.active
          ? "-"
          : deriveInactiveTaskReason({
              employeeActive: task.employeeActive,
              cadence: task.cadence,
              scheduleDetail: task.scheduleDetail,
              description: task.taskDescription,
              hasPause: task.hasPause,
            });
        return {
          id: task.id,
          searchText: `${task.taskCode} ${task.employeeName} ${task.cadence} ${task.priority} ${reason}`,
          sortValues: {
            code: task.taskCode,
            employee: task.employeeName,
            cadence: task.cadence,
            priority: task.priority,
          },
          filterValues: {
            employee: task.employeeName,
            cadence: task.cadence,
            active: task.active ? "Active" : "Inactive",
            priority: task.priority,
          },
          cells: [
            <span key="code" className="font-black">{task.taskCode}</span>,
            task.employeeName,
            `${task.cadence}${task.scheduleDetail ? ` / ${task.scheduleDetail}` : ""}`,
            task.priority,
            <span key="status" className={task.active && task.employeeActive ? "sticker bg-brand-green" : "sticker bg-paper"}>
              {!task.employeeActive ? "Employee archived" : task.active ? "Active" : "Inactive"}
            </span>,
            reason,
            canWrite ? (
              <DeleteTaskButton
                key="actions"
                taskId={task.id}
                taskCode={task.taskCode}
                taskDescription={task.taskDescription}
              />
            ) : null,
          ],
        };
      })}
      filters={[
        { key: "employee", label: "Employee", options: [...new Set(tasks.map((task) => task.employeeName))].sort() },
        { key: "cadence", label: "Cadence", options: [...new Set(tasks.map((task) => task.cadence))].sort() },
        { key: "active", label: "Status", options: ["Active", "Inactive"] },
        { key: "priority", label: "Priority", options: ["HIGH", "MEDIUM", "LOW"] },
      ]}
      initialFilters={inactiveOnly ? { active: "Inactive" } : {}}
      selectable={canWrite}
      selectionToolbar={(selectedIds) => (
        <TaskBulkActions selectedIds={selectedIds} tasks={tasks} />
      )}
      empty={<p className="p-5 font-bold">No tasks match this filter.</p>}
    />
  );
}
