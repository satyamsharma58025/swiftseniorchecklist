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

function tomorrowKey(): string {
  return istDateKey(addDays(istDateKey(), 1));
}

export function OnboardingWizard() {
  const [employees, setEmployees] = useState<PreviewEmployee[]>([]);
  const [targetDate, setTargetDate] = useState(tomorrowKey);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);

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

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const file = (event.currentTarget.elements.namedItem("file") as HTMLInputElement).files?.[0];
    if (!file) {
      setMessage("Choose a workbook.");
      setBusy(false);
      return;
    }
    const form = new FormData();
    form.set("file", file);
    const response = await fetch("/api/admin/onboarding", { method: "POST", body: form });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(payload?.message ?? payload?.error ?? "Unable to parse workbook.");
      setBusy(false);
      return;
    }
    setEmployees(payload.employees ?? []);
    setMessage(`Dry-run ready: ${payload.employees?.length ?? 0} employees parsed.`);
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
      <form onSubmit={upload} className="border-[3px] border-ink bg-white p-5 neo-shadow-sm">
        <label className="block text-sm font-black">Job-description workbook<input name="file" type="file" accept=".xls,.xlsx" className="mt-2 block w-full" /></label>
        <button type="submit" disabled={busy} className="neo-press neo-border mt-4 bg-electric-lime px-4 py-3 font-black disabled:opacity-60">Upload and dry-run</button>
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
            <section key={`${employee.sheetName}-${employee.sourceName}`} className="border-[3px] border-ink bg-white p-5 neo-shadow-sm">
              <h2 className="brand-display text-2xl">{employee.sourceName}</h2>
              <p className="mt-1 text-sm text-ink/70">Sheet: {employee.sheetName} · Match: {employee.matchStatus}{employee.matchName ? ` (${employee.matchName})` : ""}</p>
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
                    <select value={task.cadence} onChange={(event) => updateTask(employeeIndex, taskIndex, { cadence: event.target.value as JdTask["cadence"], scheduleDetail: event.target.value === "DAILY" || event.target.value === "AS_REQUIRED" ? null : task.scheduleDetail })} className="neo-border bg-white px-2 py-2">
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
