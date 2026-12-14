"use client";

import { useMemo, useState } from "react";

import { InlineResult } from "@/components/ui/InlineResult";
import { PhoneInput } from "@/components/ui/PhoneInput";
import type { JdEmployee, JdTask } from "@/lib/domain/jd-parser";
import { addDays, istDateKey } from "@/lib/dates";

type PreviewEmployee = JdEmployee & {
  matchEmployeeId?: string;
  matchStatus?: "exact" | "fuzzy" | "create";
  matchName?: string;
  similarity?: number;
};

type ManualTaskDraft = {
  lineNumber: string;
  description: string;
  cadence: JdTask["cadence"];
  scheduleDetail: string;
};

type CandidateEmployee = {
  id: string;
  name: string;
};

function tomorrowKey(): string {
  return istDateKey(addDays(istDateKey(), 1));
}

function normalizeName(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}

function emptyTask(lineNumber: number): ManualTaskDraft {
  return { lineNumber: String(lineNumber), description: "", cadence: "DAILY", scheduleDetail: "" };
}

export function OnboardingWizard() {
  const [employees, setEmployees] = useState<PreviewEmployee[]>([]);
  const [targetDate, setTargetDate] = useState(tomorrowKey);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const [manualName, setManualName] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const [manualTasks, setManualTasks] = useState<ManualTaskDraft[]>([emptyTask(1)]);

  const blocking = useMemo(() => {
    const problems: string[] = [];
    for (const employee of employees) {
      if (employee.matchStatus === "create" && !employee.phone) problems.push(`${employee.sourceName}: phone is required`);
      if (employee.matchStatus === "fuzzy" && !employee.confirmMatch) problems.push(`${employee.sourceName}: confirm fuzzy match`);
      for (const task of employee.tasks) {
        if (task.cadence === "CONFIRM") problems.push(`${employee.sourceName} task ${task.lineNumber}: cadence confirmation required`);
        if (task.scheduleDetail === "TODO_CONFIRM") problems.push(`${employee.sourceName} task ${task.lineNumber}: schedule confirmation required`);
      }
    }
    return problems;
  }, [employees]);

  function updateEmployee(index: number, patch: Partial<PreviewEmployee>) {
    setEmployees((current) => current.map((employee, employeeIndex) => employeeIndex === index ? { ...employee, ...patch } : employee));
  }

  function updateTask(employeeIndex: number, taskIndex: number, patch: Partial<JdTask>) {
    setEmployees((current) => current.map((employee, index) => index === employeeIndex
      ? { ...employee, tasks: employee.tasks.map((task, taskPosition) => taskPosition === taskIndex ? { ...task, ...patch } : task) }
      : employee));
  }

  function removeEmployee(index: number) {
    setEmployees((current) => current.filter((_, employeeIndex) => employeeIndex !== index));
  }

  function updateManualTask(index: number, patch: Partial<ManualTaskDraft>) {
    setManualTasks((current) => current.map((task, taskIndex) => taskIndex === index ? { ...task, ...patch } : task));
  }

  function addManualTask() {
    setManualTasks((current) => [...current, emptyTask(current.length + 1)]);
  }

  function removeManualTask(index: number) {
    setManualTasks((current) => current.filter((_, taskIndex) => taskIndex !== index));
  }

  async function addManualEmployee(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);

    const sourceName = manualName.trim();
    if (!sourceName) {
      setMessage("Enter an employee name.");
      setBusy(false);
      return;
    }

    const parsedTasks: JdTask[] = [];
    for (const draft of manualTasks) {
      const lineNumber = Number.parseInt(draft.lineNumber, 10);
      const description = draft.description.trim();
      if (!Number.isInteger(lineNumber) || lineNumber <= 0 || !description) {
        setMessage("Every task needs a positive line number and description.");
        setBusy(false);
        return;
      }
      const scheduleDetail = draft.cadence === "DAILY" || draft.cadence === "AS_REQUIRED" || draft.cadence === "CONFIRM"
        ? null
        : draft.scheduleDetail.trim() || "TODO_CONFIRM";
      parsedTasks.push({
        lineNumber,
        description,
        cadence: draft.cadence,
        frequencyText: draft.cadence,
        scheduleDetail,
      });
    }

    if (!parsedTasks.length) {
      setMessage("Add at least one task.");
      setBusy(false);
      return;
    }

    const response = await fetch("/api/admin/onboarding");
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(payload?.message ?? payload?.error ?? "Unable to load existing employees.");
      setBusy(false);
      return;
    }

    const candidates = Array.isArray(payload.employees) ? payload.employees as CandidateEmployee[] : [];
    const exact = candidates.find((candidate) => normalizeName(candidate.name) === normalizeName(sourceName));
    if (!exact && !manualPhone.trim()) {
      setMessage("Phone is required for a new employee.");
      setBusy(false);
      return;
    }

    const employee: PreviewEmployee = {
      sheetName: "Manual entry",
      sourceName: exact?.name ?? sourceName,
      nameCell: exact?.name ?? sourceName,
      phone: exact ? undefined : manualPhone.trim(),
      matchEmployeeId: exact?.id,
      matchStatus: exact ? "exact" : "create",
      tasks: parsedTasks,
    };
    setEmployees((current) => [...current, employee]);
    setManualName("");
    setManualPhone("");
    setManualTasks([emptyTask(1)]);
    setMessage(exact ? `Added ${exact.name} for review.` : `Added ${sourceName} as a new employee for review.`);
    setBusy(false);
  }

  async function activate() {
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/admin/onboarding/activate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetDate, employees }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(payload?.message ?? payload?.error ?? "Activation failed.");
      setBusy(false);
      return;
    }
    setIdempotencyKey(payload.run?.idempotencyKey ?? null);
    setMessage(payload.duplicate ? "This payload was already activated; zero writes." : `Activated ${payload.run?.employeeCount ?? 0} employees and ${payload.run?.taskCount ?? 0} tasks.`);
    setBusy(false);
  }

  async function revert() {
    if (!idempotencyKey) return;
    setBusy(true);
    const response = await fetch("/api/admin/onboarding/revert", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idempotencyKey }),
    });
    const payload = await response.json().catch(() => ({}));
    setMessage(response.ok ? `Reverted ${payload.tasksDeactivated ?? 0} tasks and removed ${payload.checklistRowsRemoved ?? 0} untouched rows.` : payload?.error ?? "Revert failed.");
    setBusy(false);
  }

  return (
    <div className="space-y-6">
      <form onSubmit={addManualEmployee} className="border-[3px] border-ink bg-white p-5 neo-shadow-sm">
        <h2 className="brand-display text-2xl">Add employee and tasks</h2>
        <p className="mt-2 text-sm text-ink/70">Enter the employee name. Existing employees are matched automatically; new employees require a phone number.</p>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label className="block text-sm font-black">Employee name
            <input value={manualName} onChange={(event) => setManualName(event.target.value)} className="neo-border mt-2 w-full px-3 py-2" placeholder="Employee name" />
          </label>
          <label className="block text-sm font-black">Phone for a new employee
            <PhoneInput value={manualPhone} onChange={setManualPhone} />
          </label>
        </div>

        <div className="mt-5 space-y-3">
          {manualTasks.map((task, taskIndex) => (
            <div key={taskIndex} className="grid gap-3 border-t-[3px] border-ink pt-3 md:grid-cols-[5rem_1fr_10rem_10rem_auto]">
              <label className="text-sm font-black">Line
                <input value={task.lineNumber} onChange={(event) => updateManualTask(taskIndex, { lineNumber: event.target.value })} inputMode="numeric" className="neo-border mt-1 w-full px-2 py-2" />
              </label>
              <label className="text-sm font-black">Task description
                <input value={task.description} onChange={(event) => updateManualTask(taskIndex, { description: event.target.value })} className="neo-border mt-1 w-full px-2 py-2" />
              </label>
              <label className="text-sm font-black">Cadence
                <select value={task.cadence} onChange={(event) => updateManualTask(taskIndex, { cadence: event.target.value as JdTask["cadence"], scheduleDetail: event.target.value === "DAILY" || event.target.value === "AS_REQUIRED" || event.target.value === "CONFIRM" ? "" : task.scheduleDetail })} className="neo-border mt-1 w-full px-2 py-2">
                  {["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "AS_REQUIRED", "CONFIRM"].map((cadence) => <option key={cadence} value={cadence}>{cadence}</option>)}
                </select>
              </label>
              {task.cadence === "DAILY" || task.cadence === "AS_REQUIRED" || task.cadence === "CONFIRM" ? (
                <span className="self-end pb-2 text-sm text-ink/70">{task.cadence === "AS_REQUIRED" ? "Excluded" : task.cadence === "CONFIRM" ? "Confirmation required" : "Every day"}</span>
              ) : (
                <label className="text-sm font-black">Schedule
                  <input value={task.scheduleDetail} onChange={(event) => updateManualTask(taskIndex, { scheduleDetail: event.target.value })} placeholder="Monday or day 1" className="neo-border mt-1 w-full px-2 py-2" />
                </label>
              )}
              {manualTasks.length > 1 ? <button type="button" onClick={() => removeManualTask(taskIndex)} className="neo-press neo-border self-end bg-hot-pink px-3 py-2 font-black">Remove</button> : null}
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={addManualTask} className="neo-press neo-border bg-cyber-cyan px-4 py-3 font-black">Add another task</button>
          <button type="submit" disabled={busy} className="neo-press neo-border bg-electric-lime px-4 py-3 font-black disabled:opacity-60">Add employee to review</button>
        </div>
      </form>

      {message ? <InlineResult message={message} tone={blocking.length ? "error" : "success"} /> : null}

      {employees.length ? (
        <>
          <div className="border-[3px] border-ink bg-white p-5">
            <label className="block text-sm font-black">Activation date<input type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} className="neo-border mt-2 w-full px-3 py-2" /></label>
          </div>

          {blocking.length ? (
            <div role="alert" className="border-[3px] border-ink bg-hot-pink p-4">
              <p className="font-black">Blocking confirmations</p>
              <ul className="mt-2 list-disc pl-5">{blocking.map((problem) => <li key={problem}>{problem}</li>)}</ul>
            </div>
          ) : null}

          {employees.map((employee, employeeIndex) => (
            <section key={`${employee.sheetName}-${employee.sourceName}-${employeeIndex}`} className="border-[3px] border-ink bg-white p-5 neo-shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="brand-display text-2xl">{employee.sourceName}</h2>
                  <p className="mt-1 text-sm text-ink/70">Match: {employee.matchStatus}{employee.matchName ? ` (${employee.matchName})` : ""}</p>
                </div>
                <button type="button" onClick={() => removeEmployee(employeeIndex)} className="neo-press neo-border bg-hot-pink px-3 py-2 font-black">Remove employee</button>
              </div>
              {employee.matchStatus === "create" ? (
                <label className="mt-4 block text-sm font-black">Phone required for new employee<PhoneInput value={employee.phone ?? ""} onChange={(phone) => updateEmployee(employeeIndex, { phone })} /></label>
              ) : null}
              {employee.matchStatus === "fuzzy" ? (
                <label className="mt-4 flex items-center gap-3 text-sm font-bold"><input type="checkbox" checked={Boolean(employee.confirmMatch)} onChange={(event) => updateEmployee(employeeIndex, { confirmMatch: event.target.checked })} />Confirm this employee match</label>
              ) : null}

              <div className="mt-5 space-y-3">
                {employee.tasks.map((task, taskIndex) => (
                  <div key={`${task.lineNumber}-${task.description}`} className="grid gap-3 border-t-[3px] border-ink pt-3 md:grid-cols-[5rem_1fr_10rem_10rem]">
                    <span className="font-black">{task.lineNumber}</span>
                    <span>{task.description}</span>
                    <select value={task.cadence} onChange={(event) => updateTask(employeeIndex, taskIndex, { cadence: event.target.value as JdTask["cadence"], scheduleDetail: event.target.value === "DAILY" || event.target.value === "AS_REQUIRED" || event.target.value === "CONFIRM" ? null : task.scheduleDetail })} className="neo-border bg-white px-2 py-2">
                      {["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "AS_REQUIRED", "CONFIRM"].map((cadence) => <option key={cadence} value={cadence}>{cadence}</option>)}
                    </select>
                    {task.cadence === "DAILY" || task.cadence === "AS_REQUIRED" || task.cadence === "CONFIRM" ? (
                      <span className="text-sm text-ink/70">{task.cadence === "AS_REQUIRED" ? "Excluded" : task.cadence === "CONFIRM" ? "Confirmation required" : "Every day"}</span>
                    ) : (
                      <input value={task.scheduleDetail ?? ""} onChange={(event) => updateTask(employeeIndex, taskIndex, { scheduleDetail: event.target.value || null })} placeholder="Weekday or day" className="neo-border bg-white px-2 py-2" />
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}

          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={busy || blocking.length > 0} onClick={activate} className="neo-press neo-border bg-sun-yellow px-5 py-3 font-black disabled:opacity-60">Activate onboarding</button>
            {idempotencyKey ? <button type="button" disabled={busy} onClick={revert} className="neo-press neo-border bg-hot-pink px-5 py-3 font-black disabled:opacity-60">Revert this run</button> : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
