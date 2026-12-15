"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { Drawer } from "@/components/ui/Drawer";
import { type Cadence, validateScheduleDetail } from "@/lib/cadence";

export function TaskForm({
  employee,
  onCancel,
}: {
  employee: { id: string; name: string };
  onCancel: () => void;
}) {
  const router = useRouter();
  const [taskDescription, setTaskDescription] = useState("");
  const [cadence, setCadence] = useState("WEEKLY");
  const [scheduleDetail, setScheduleDetail] = useState("Monday");
  const [priority, setPriority] = useState("MEDIUM");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const scheduleHint = useMemo(() => {
    switch (cadence) {
      case "WEEKLY":
        return "Use a weekday name such as Monday.";
      case "MONTHLY":
      case "QUARTERLY":
        return "Use a numeric day of month such as 12.";
      case "YEARLY":
        return "Use a value like 15-Aug or 1-Jan.";
      default:
        return "Required for recurring schedules.";
    }
  }, [cadence]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    const validation = validateScheduleDetail(cadence as Cadence, scheduleDetail || null);
    if (!validation.valid) {
      setError(validation.message ?? "This cadence requires a valid schedule detail.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/admin/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: employee.id,
          taskDescription,
          cadence,
          scheduleDetail,
          priority,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.error || "Unable to create task.");
      }

      const startsOn = payload.startsOn ? ` It is eligible from ${payload.startsOn}.` : "";
      const syncMessage = payload.sync?.status === "SYNCED"
        ? " Today's checklist has been updated."
        : payload.sync?.status === "PENDING"
          ? " The task was saved, but today's checklist sync is pending; scheduled automation will retry."
          : "";
      setSuccess(`${payload.taskCode} created for ${employee.name}.${startsOn}${syncMessage}`);
      setTaskDescription("");
      setScheduleDetail(cadence === "WEEKLY" ? "Monday" : cadence === "YEARLY" ? "15-Aug" : "1");
      router.refresh();
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Unable to create task.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Drawer open title={`Add task for ${employee.name}`} onClose={onCancel}>
    <form id="task-form" onSubmit={handleSubmit} aria-describedby={error ? "task-form-error" : undefined} className="grid gap-4 border-[3px] border-ink bg-white p-5 neo-shadow-md md:grid-cols-2 md:p-6">
      <div className="neo-border bg-paper p-3 text-sm md:col-span-2">
        <p className="font-black">{employee.name}</p>
        <p className="mt-1 text-xs text-ink/70">A unique task ID will be generated automatically when you save.</p>
      </div>

      <div className="space-y-2 md:col-span-2">
        <label htmlFor="taskDescription" className="text-[10px] font-black uppercase tracking-[0.2em] text-ink/75">Task description</label>
        <input
          id="taskDescription"
          value={taskDescription}
          onChange={(event) => setTaskDescription(event.target.value)}
          placeholder="Daily line clearance check"
          className="neo-border w-full bg-paper px-3 py-2.5 text-sm text-ink outline-none focus:shadow-[4px_4px_0_0_var(--ink)]"
          required
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="cadence" className="text-[10px] font-black uppercase tracking-[0.2em] text-ink/75">Cadence</label>
        <select
          id="cadence"
          value={cadence}
          onChange={(event) => setCadence(event.target.value)}
          className="neo-border w-full bg-paper px-3 py-2.5 text-sm text-ink outline-none focus:shadow-[4px_4px_0_0_var(--ink)]"
        >
          <option value="DAILY">Daily</option>
          <option value="WEEKLY">Weekly</option>
          <option value="MONTHLY">Monthly</option>
          <option value="QUARTERLY">Quarterly</option>
          <option value="YEARLY">Yearly</option>
        </select>
      </div>

      <div className="space-y-2">
        <label htmlFor="priority" className="text-[10px] font-black uppercase tracking-[0.2em] text-ink/75">Priority</label>
        <select
          id="priority"
          value={priority}
          onChange={(event) => setPriority(event.target.value)}
          className="neo-border w-full bg-paper px-3 py-2.5 text-sm text-ink outline-none focus:shadow-[4px_4px_0_0_var(--ink)]"
        >
          <option value="HIGH">HIGH — 2h reminders, rapid escalation</option>
          <option value="MEDIUM">MEDIUM — 4h reminders</option>
          <option value="LOW">LOW — 4h reminders, slower escalation</option>
        </select>
      </div>

      <div className="space-y-2 md:col-span-2">
        <label htmlFor="scheduleDetail" className="text-[10px] font-black uppercase tracking-[0.2em] text-ink/75">Schedule detail</label>
        <input
          id="scheduleDetail"
          value={scheduleDetail}
          onChange={(event) => setScheduleDetail(event.target.value)}
          placeholder={scheduleHint}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "schedule-hint task-form-error" : "schedule-hint"}
          className="neo-border w-full bg-paper px-3 py-2.5 text-sm text-ink outline-none focus:shadow-[4px_4px_0_0_var(--ink)]"
        />
        <p id="schedule-hint" className="text-xs text-ink/70">{scheduleHint}</p>
      </div>

      <div className="md:col-span-2 flex items-center justify-between gap-3">
        <div className="text-sm text-ink/75">Recurrence must match the cadence rules before the task can be saved.</div>
        <button
          type="submit"
          disabled={submitting}
          className="neo-press neo-border bg-sun-yellow px-4 py-3 text-[10px] font-black uppercase tracking-[0.18em] text-ink disabled:opacity-60"
        >
          {submitting ? "Saving..." : "Create task"}
        </button>
      </div>

      {error ? <div id="task-form-error" role="alert" aria-live="assertive" className="md:col-span-2 border-[3px] border-ink bg-hot-pink px-3 py-2 text-sm font-semibold text-ink">{error}</div> : null}
      {success ? <div role="status" aria-live="polite" className="md:col-span-2 border-[3px] border-ink bg-brand-green px-3 py-2 text-sm font-semibold text-ink">{success}</div> : null}
    </form>
    </Drawer>
  );
}
