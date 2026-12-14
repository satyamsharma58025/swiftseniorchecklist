"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { validateScheduleDetail, type Cadence } from "@/lib/cadence";
import { applyFrequencyPolicy } from "@/lib/domain/frequency-policy";
import type { TaskMasterTableTask } from "@/app/admin/tasks/_components/TaskMasterTable";

type Operation = "ACTIVATE" | "DEACTIVATE" | "CHANGE_SCHEDULE";

export function TaskBulkActions({
  selectedIds,
  tasks,
}: {
  selectedIds: readonly string[];
  tasks: TaskMasterTableTask[];
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Operation | "ACTIVATE_PREVIEW" | null>(null);
  const [cadence, setCadence] = useState<Cadence>("DAILY");
  const [scheduleDetail, setScheduleDetail] = useState("");
  const [preview, setPreview] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedTasks = tasks.filter((task) => selectedIds.includes(task.id));

  async function request(operation: Operation, nextCadence?: Cadence, nextScheduleDetail?: string | null) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/tasks/bulk", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          taskIds: selectedIds,
          operation,
          expectedUpdatedAt: Object.fromEntries(selectedTasks.map((task) => [task.id, task.updatedAt])),
          cadence: nextCadence,
          scheduleDetail: nextScheduleDetail,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.message || payload?.error || "Bulk task update failed.");
      setMode(null);
      setPreview([]);
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Bulk task update failed.");
    } finally {
      setBusy(false);
    }
  }

  function activate() {
    setError(null);
    if (selectedTasks.some((task) => task.taskCode.startsWith("MANUAL-") || !task.employeeActive)) {
      setError("MANUAL- tasks and tasks for inactive employees cannot be activated.");
      return;
    }
    const invalid = selectedTasks.filter((task) =>
      !validateScheduleDetail(task.cadence, task.scheduleDetail).valid,
    );
    if (!invalid.length) {
      void request("ACTIVATE");
      return;
    }
    try {
      const proposals = invalid.map((task) => {
        const policy = applyFrequencyPolicy({
          employeeName: task.employeeName,
          description: task.taskDescription,
          statedCadence: task.cadence,
          statedScheduleDetail: task.scheduleDetail,
        });
        if (policy.cadence === "NEEDS_DATE") {
          throw new Error(`${task.taskCode} requires a date before activation.`);
        }
        return `${task.taskCode}: ${policy.cadence}/${policy.scheduleDetail ?? "no-detail"}`;
      });
      setPreview(proposals);
      setMode("ACTIVATE_PREVIEW");
    } catch (policyError) {
      setError(policyError instanceof Error ? policyError.message : "Unable to apply frequency policy.");
    }
  }

  function changeSchedule() {
    setError(null);
    setCadence("DAILY");
    setScheduleDetail("");
    setMode("CHANGE_SCHEDULE");
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-black uppercase">{selectedIds.length} selected</span>
        <button type="button" onClick={activate} disabled={busy} className="neo-press border-[3px] border-ink bg-brand-green px-3 py-2 text-xs font-black uppercase">Activate</button>
        <button type="button" onClick={() => void request("DEACTIVATE")} disabled={busy} className="neo-press border-[3px] border-ink bg-sun-yellow px-3 py-2 text-xs font-black uppercase">Deactivate</button>
        <button type="button" onClick={changeSchedule} disabled={busy} className="neo-press border-[3px] border-ink bg-cyber-cyan px-3 py-2 text-xs font-black uppercase">Change schedule</button>
      </div>
      {error ? <p role="alert" className="mt-2 text-sm font-bold text-red-800">{error}</p> : null}
      <ConfirmDialog
        open={mode === "ACTIVATE_PREVIEW"}
        title="Apply frequency policy?"
        description={preview.join("\n")}
        confirmLabel="Apply and activate"
        onConfirm={() => void request("ACTIVATE")}
        onCancel={() => setMode(null)}
      />
      {mode === "CHANGE_SCHEDULE" ? (
        <div role="presentation" className="fixed inset-0 z-50 grid place-items-center bg-ink/60 p-4">
          <div role="alertdialog" aria-modal="true" aria-label="Change schedule" className="w-full max-w-md border-[3px] border-ink bg-white p-5 neo-shadow-lg">
            <h2 className="brand-display text-2xl">Change schedule</h2>
            <label className="mt-4 block text-sm font-bold">Cadence
              <select value={cadence} onChange={(event) => setCadence(event.target.value as Cadence)} className="neo-border mt-2 w-full px-3 py-2">
                {["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"].map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label className="mt-4 block text-sm font-bold">Schedule detail
              <input value={scheduleDetail} onChange={(event) => setScheduleDetail(event.target.value)} placeholder="Monday, 1, or 15-Aug" className="neo-border mt-2 w-full px-3 py-2" />
            </label>
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setMode(null)} className="neo-border bg-paper px-4 py-2 font-bold">Cancel</button>
              <button type="button" disabled={busy} onClick={() => void request("CHANGE_SCHEDULE", cadence, scheduleDetail || null)} className="neo-border bg-cyber-cyan px-4 py-2 font-bold">Save</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
