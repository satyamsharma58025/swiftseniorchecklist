import type { LucideIcon } from "lucide-react";

export function StatCard({ label, value, detail, icon: Icon }: { label: string; value: string | number; detail?: string; icon: LucideIcon }) {
  return (
    <article className="border-[3px] border-ink bg-white p-4 neo-shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div><p className="text-[10px] font-black uppercase tracking-[0.16em] text-ink/70">{label}</p><p className="mt-2 text-3xl font-black">{value}</p>{detail ? <p className="mt-2 text-xs text-ink/70">{detail}</p> : null}</div>
        <Icon aria-hidden="true" size={22} />
      </div>
    </article>
  );
}
