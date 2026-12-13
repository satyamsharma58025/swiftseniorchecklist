"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Drawer } from "@/components/ui/Drawer";
import { InlineResult } from "@/components/ui/InlineResult";
import { PhoneInput } from "@/components/ui/PhoneInput";

export function EmployeeCreateButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [department, setDepartment] = useState("Operations");
  const [designation, setDesignation] = useState("Employee");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/admin/employees", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, phone: phone || null, department, designation }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(payload?.message ?? payload?.error ?? "Unable to create employee.");
      setBusy(false);
      return;
    }
    setOpen(false);
    setName("");
    setPhone("");
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="neo-press neo-border bg-electric-lime px-4 py-3 text-sm font-black">Add employee</button>
      <Drawer open={open} title="Add employee" onClose={() => setOpen(false)}>
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-bold">Name<input required value={name} onChange={(event) => setName(event.target.value)} className="neo-border mt-2 w-full bg-white px-3 py-2" /></label>
          <label className="block text-sm font-bold">Phone<PhoneInput value={phone} onChange={setPhone} /></label>
          <label className="block text-sm font-bold">Department<input required value={department} onChange={(event) => setDepartment(event.target.value)} className="neo-border mt-2 w-full bg-white px-3 py-2" /></label>
          <label className="block text-sm font-bold">Designation<input required value={designation} onChange={(event) => setDesignation(event.target.value)} className="neo-border mt-2 w-full bg-white px-3 py-2" /></label>
          {message ? <InlineResult message={message} tone="error" /> : null}
          <button type="submit" disabled={busy} className="neo-press neo-border bg-sun-yellow px-4 py-3 font-black disabled:opacity-60">{busy ? "Saving…" : "Create employee"}</button>
        </form>
      </Drawer>
    </>
  );
}
