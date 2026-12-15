"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Drawer } from "@/components/ui/Drawer";
import { InlineResult } from "@/components/ui/InlineResult";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

function generatePassword(length = 12): string {
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (value) => ALPHABET[value % ALPHABET.length]).join("");
}

type User = {
  id: string;
  name: string;
  loginId: string;
  role: "MANAGER" | "SENIOR" | "EMPLOYEE";
  phone: string | null;
  passwordResetRequestedAt: string | null;
};

export function UserEditButton({ user }: { user: User }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(user.name);
  const [loginId, setLoginId] = useState(user.loginId);
  const [role, setRole] = useState(user.role);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    if (password && password !== confirmPassword) {
      setMessage("The two password values do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          loginId,
          role,
          phone,
          password: password || undefined,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.message ?? payload?.error ?? "Unable to update user.");
      setGeneratedPassword(password || null);
      setPassword("");
      setConfirmPassword("");
      if (!password) setOpen(false);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update user.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="neo-press neo-border bg-cyber-cyan px-3 py-2 text-[10px] font-black uppercase">
        Edit
      </button>
      <Drawer open={open} title={`Edit ${user.name}`} onClose={() => !busy && setOpen(false)}>
        <form onSubmit={submit} className="space-y-4">
          {user.passwordResetRequestedAt ? (
            <div className="border-[3px] border-ink bg-sun-yellow p-3 text-sm font-bold">
              Password reset requested at {new Date(user.passwordResetRequestedAt).toLocaleString("en-IN")}.
            </div>
          ) : null}
          <label className="block text-sm font-bold">
            Full name
            <input required minLength={2} value={name} onChange={(event) => setName(event.target.value)} className="neo-border mt-2 w-full bg-white px-3 py-2" />
          </label>
          <label className="block text-sm font-bold">
            User id
            <input required minLength={3} value={loginId} onChange={(event) => setLoginId(event.target.value)} className="neo-border mt-2 w-full bg-white px-3 py-2" />
          </label>
          <label className="block text-sm font-bold">
            Authorization role
            <select value={role} onChange={(event) => setRole(event.target.value as User["role"])} className="neo-border mt-2 w-full bg-white px-3 py-2">
              <option value="EMPLOYEE">Employee</option>
              <option value="SENIOR">Senior</option>
              <option value="MANAGER">Manager</option>
            </select>
          </label>
          <label className="block text-sm font-bold">
            Phone
            <input value={phone} onChange={(event) => setPhone(event.target.value)} className="neo-border mt-2 w-full bg-white px-3 py-2" />
          </label>
          <div className="border-[3px] border-ink bg-paper p-4">
            <p className="text-sm font-black">Reset password</p>
            <p className="mt-1 text-xs text-ink/75">Leave blank to keep the current password.</p>
            <div className="mt-3 flex gap-2">
              <input
                type="password"
                minLength={password ? 8 : undefined}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                className="neo-border min-h-11 flex-1 bg-white px-3 py-2"
              />
              <button type="button" onClick={() => setPassword(generatePassword())} className="neo-press neo-border bg-sun-yellow px-3 text-xs font-black">
                Generate
              </button>
            </div>
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Confirm password"
              autoComplete="new-password"
              className="neo-border mt-2 min-h-11 w-full bg-white px-3 py-2"
            />
          </div>
          {message ? <InlineResult message={message} tone="error" /> : null}
          {generatedPassword ? (
            <div role="status" className="border-[3px] border-ink bg-brand-green p-3 text-sm font-bold">
              Password reset. Share this once: <span className="font-mono">{generatedPassword}</span>
            </div>
          ) : null}
          <button type="submit" disabled={busy} className="neo-press neo-border w-full bg-sun-yellow px-4 py-3 font-black disabled:opacity-60">
            {busy ? "Saving…" : "Save user"}
          </button>
        </form>
      </Drawer>
    </>
  );
}
