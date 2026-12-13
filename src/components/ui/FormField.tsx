import type { ReactNode } from "react";

export function FormField({ label, htmlFor, hint, error, children }: { label: string; htmlFor: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="text-[10px] font-black uppercase tracking-[0.2em] text-ink/75">{label}</label>
      {children}
      {hint ? <p className="text-xs text-ink/70">{hint}</p> : null}
      {error ? <p role="alert" className="text-xs font-bold text-hot-pink">{error}</p> : null}
    </div>
  );
}
