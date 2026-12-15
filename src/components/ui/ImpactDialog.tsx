"use client";

import { useState } from "react";

export function ImpactDialog({ open, title, description, counts, confirmText, onConfirm, onCancel, busy = false, error }: {
  open: boolean;
  title: string;
  description?: string;
  counts: Array<{ label: string; count: number }>;
  confirmText: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
  error?: string | null;
}) {
  const [typed, setTyped] = useState("");
  if (!open) return null;
  return (
    <div role="presentation" className="fixed inset-0 z-50 grid place-items-center bg-ink/60 p-4">
      <div role="alertdialog" aria-modal="true" aria-label={title} className="w-full max-w-md border-[3px] border-ink bg-white p-5 neo-shadow-lg">
        <h2 className="brand-display text-2xl">{title}</h2>
        {description ? <p className="mt-2 break-words text-sm font-bold text-ink">{description}</p> : null}
        <p className="mt-3 text-sm text-ink/75">This affects {counts.map(({ label, count }) => `${count} ${label}`).join(", ")}.</p>
        {error ? <p role="alert" className="mt-3 border-[2px] border-ink bg-hot-pink p-3 text-sm font-bold">{error}</p> : null}
        <label className="mt-4 block text-sm font-bold">Type &quot;{confirmText}&quot;<input value={typed} onChange={(event) => setTyped(event.target.value)} className="neo-border mt-2 w-full px-3 py-2" /></label>
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" disabled={busy} onClick={onCancel} className="neo-border bg-paper px-4 py-2 font-bold disabled:opacity-40">Cancel</button>
          <button type="button" disabled={busy || typed !== confirmText} onClick={onConfirm} className="neo-border bg-hot-pink px-4 py-2 font-bold disabled:opacity-40">Delete</button>
        </div>
      </div>
    </div>
  );
}
