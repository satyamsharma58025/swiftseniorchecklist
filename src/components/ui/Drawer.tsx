"use client";

import type { ReactNode } from "react";

export function Drawer({
  open,
  title,
  onClose,
  children,
  size = "default",
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  size?: "default" | "wide";
}) {
  if (!open) return null;
  const widthClass = size === "wide"
    ? "w-full max-w-none sm:w-[85vw] sm:max-w-3xl lg:w-1/2 2xl:w-[48vw] 2xl:max-w-none"
    : "w-full max-w-xl";

  return (
    <div role="presentation" className="fixed inset-0 z-50 flex justify-end bg-ink/60" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside role="dialog" aria-modal="true" aria-label={title} className={`h-full min-w-0 shrink-0 ${widthClass} overflow-y-auto border-l-[3px] border-ink bg-paper p-5 shadow-[-6px_0_0_0_var(--ink)]`}>
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="brand-display text-2xl">{title}</h2>
          <button type="button" onClick={onClose} className="neo-border bg-white px-3 py-2 font-bold">Close</button>
        </div>
        {children}
      </aside>
    </div>
  );
}
