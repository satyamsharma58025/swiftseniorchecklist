"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Drawer } from "@/components/ui/Drawer";
import { InlineResult } from "@/components/ui/InlineResult";
import { PhoneInput } from "@/components/ui/PhoneInput";

export function EmployeeEditButton({ employee }: { employee: { id: string; name: string; phone: string | null; department: string; designation: string } }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(employee.phone ?? "");
  const [department, setDepartment] = useState(employee.department);
  const [designation, setDesignation] = useState(employee.designation);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const response = await fetch(`/api/admin/employees/${employee.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ phone: phone || null, department, designation, reason: "Edited from employee roster" }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(payload?.message ?? payload?.error ?? "Unable to update employee.");
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="neo-press neo-border bg-cyber-cyan px-3 py-2 text-[10px] font-black uppercase">Edit</button>
      <Drawer open={open} title={`Edit ${employee.name}`} onClose={() => setOpen(false)}>
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-bold">Phone<PhoneInput value={phone} onChange={setPhone} /></label>
          <label className="block text-sm font-bold">Department<input value={department} onChange={(event) => setDepartment(event.target.value)} className="neo-border mt-2 w-full bg-white px-3 py-2" /></label>
          <label className="block text-sm font-bold">Designation<input value={designation} onChange={(event) => setDesignation(event.target.value)} className="neo-border mt-2 w-full bg-white px-3 py-2" /></label>
          {message ? <InlineResult message={message} tone="error" /> : null}
          <button type="submit" className="neo-press neo-border bg-sun-yellow px-4 py-3 font-black">Save changes</button>
        </form>
      </Drawer>
    </>
  );
}
