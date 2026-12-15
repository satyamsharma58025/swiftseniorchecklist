"use client";

import { useState } from "react";

export function ForgotPasswordForm() {
  const [open, setOpen] = useState(false);
  const [loginId, setLoginId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ loginId }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.message ?? payload?.error ?? "Unable to submit reset request.");
      setMessage(payload.message ?? "Reset request submitted.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to submit reset request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 text-center">
      <button type="button" onClick={() => setOpen((current) => !current)} className="text-sm font-bold underline decoration-2 underline-offset-4">
        Forgot password?
      </button>
      {open ? (
        <form onSubmit={submit} className="mt-4 border-[3px] border-ink bg-paper p-4 text-left">
          <label className="block text-xs font-black uppercase tracking-[0.14em]">
            User id
            <input required value={loginId} onChange={(event) => setLoginId(event.target.value)} placeholder="name or email" className="neo-border mt-2 w-full bg-white px-3 py-2 text-sm normal-case" />
          </label>
          <button type="submit" disabled={busy} className="neo-press neo-border mt-3 w-full bg-sun-yellow px-3 py-2 text-sm font-black disabled:opacity-60">
            {busy ? "Submitting…" : "Request password reset"}
          </button>
          {message ? <p role="status" className="mt-3 text-sm font-semibold">{message}</p> : null}
        </form>
      ) : null}
    </div>
  );
}
