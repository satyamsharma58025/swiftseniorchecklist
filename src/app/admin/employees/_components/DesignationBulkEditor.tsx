"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { Drawer } from "@/components/ui/Drawer";
import { InlineResult } from "@/components/ui/InlineResult";

type Employee = {
  id: string;
  name: string;
  designation: string;
};

export function DesignationBulkEditor({ employees }: { employees: Employee[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [designations, setDesignations] = useState<Record<string, string>>(
    () => Object.fromEntries(employees.map((employee) => [employee.id, employee.designation])),
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return employees;
    return employees.filter((employee) => employee.name.toLowerCase().includes(needle));
  }, [employees, query]);

  const changed = employees.filter((employee) => designations[employee.id] !== employee.designation);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/employees/bulk-designations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          updates: changed.map((employee) => ({
            id: employee.id,
            designation: designations[employee.id] ?? employee.designation,
          })),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.message ?? payload?.error ?? "Unable to update designations.");
      setOpen(false);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update designations.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="neo-press neo-border bg-cyber-cyan px-4 py-3 text-sm font-black">
        Edit all designations
      </button>
      <Drawer open={open} title="Edit employee designations" onClose={() => !busy && setOpen(false)}>
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm font-semibold text-ink/75">Search the roster, edit the designation, then save all changed rows at once.</p>
          <label className="block text-sm font-bold">
            Search employees
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Employee name"
              className="neo-border mt-2 w-full bg-white px-3 py-2"
            />
          </label>
          <div className="space-y-2">
            {filtered.map((employee) => (
              <label key={employee.id} className="neo-border block bg-white p-3 text-sm font-bold">
                <span className="block">{employee.name}</span>
                <input
                  value={designations[employee.id] ?? employee.designation}
                  onChange={(event) => setDesignations((current) => ({ ...current, [employee.id]: event.target.value }))}
                  className="neo-border mt-2 w-full bg-paper px-3 py-2"
                />
              </label>
            ))}
          </div>
          {message ? <InlineResult message={message} tone="error" /> : null}
          <button
            type="submit"
            disabled={busy || changed.length === 0}
            className="neo-press neo-border w-full bg-sun-yellow px-4 py-3 font-black disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "Saving…" : `Save ${changed.length} change${changed.length === 1 ? "" : "s"}`}
          </button>
        </form>
      </Drawer>
    </>
  );
}
