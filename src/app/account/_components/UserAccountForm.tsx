"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { InlineResult } from "@/components/ui/InlineResult";

export function UserAccountForm({
  user,
}: {
  user: { name: string; loginId: string; role: "MANAGER" | "SENIOR" | "EMPLOYEE" };
}) {
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [loginId, setLoginId] = useState(user.loginId);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setProfileMessage(null);
    try {
      const response = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, loginId }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.message ?? payload?.error ?? "Unable to update profile.");
      setProfileMessage("Profile updated.");
      router.refresh();
    } catch (error) {
      setProfileMessage(error instanceof Error ? error.message : "Unable to update profile.");
    } finally {
      setBusy(false);
    }
  }

  async function savePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordMessage(null);
    if (newPassword !== confirmPassword) {
      setPasswordMessage("The two new password values do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/account/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.message ?? payload?.error ?? "Unable to change password.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("Password changed.");
    } catch (error) {
      setPasswordMessage(error instanceof Error ? error.message : "Unable to change password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <form onSubmit={saveProfile} className="neo-border bg-white p-5 neo-shadow-sm">
        <h2 className="brand-display text-2xl">Profile</h2>
        <p className="mt-2 text-sm text-ink/75">Change your name or user id. Your authorization role is managed by an administrator.</p>
        <label className="mt-4 block text-sm font-bold">
          Full name
          <input required minLength={2} value={name} onChange={(event) => setName(event.target.value)} className="neo-border mt-2 w-full bg-paper px-3 py-2" />
        </label>
        <label className="mt-4 block text-sm font-bold">
          User id
          <input required minLength={3} value={loginId} onChange={(event) => setLoginId(event.target.value)} className="neo-border mt-2 w-full bg-paper px-3 py-2" />
        </label>
        <p className="mt-3 text-xs font-bold uppercase tracking-[0.12em] text-ink/70">Role: {user.role}</p>
        {profileMessage ? <InlineResult message={profileMessage} tone={profileMessage === "Profile updated." ? "success" : "error"} /> : null}
        <button type="submit" disabled={busy} className="neo-press neo-border mt-4 bg-sun-yellow px-4 py-3 font-black disabled:opacity-60">
          Save profile
        </button>
      </form>

      <form onSubmit={savePassword} className="neo-border bg-white p-5 neo-shadow-sm">
        <h2 className="brand-display text-2xl">Change password</h2>
        <p className="mt-2 text-sm text-ink/75">Enter your current password and choose a new password of at least 8 characters.</p>
        <label className="mt-4 block text-sm font-bold">
          Current password
          <input required type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" className="neo-border mt-2 w-full bg-paper px-3 py-2" />
        </label>
        <label className="mt-4 block text-sm font-bold">
          New password
          <input required type="password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" className="neo-border mt-2 w-full bg-paper px-3 py-2" />
        </label>
        <label className="mt-4 block text-sm font-bold">
          Confirm new password
          <input required type="password" minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" className="neo-border mt-2 w-full bg-paper px-3 py-2" />
        </label>
        {passwordMessage ? <InlineResult message={passwordMessage} tone={passwordMessage === "Password changed." ? "success" : "error"} /> : null}
        <button type="submit" disabled={busy} className="neo-press neo-border mt-4 bg-electric-lime px-4 py-3 font-black disabled:opacity-60">
          Change password
        </button>
      </form>
    </div>
  );
}
