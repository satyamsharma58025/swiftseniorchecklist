"use client";

export function Tabs({ tabs, active, onChange }: { tabs: Array<{ key: string; label: string }>; active: string; onChange: (key: string) => void }) {
  return (
    <div role="tablist" className="flex flex-wrap gap-2">
      {tabs.map((tab) => (
        <button key={tab.key} type="button" role="tab" aria-selected={active === tab.key} onClick={() => onChange(tab.key)} className={`neo-border px-4 py-2 font-bold ${active === tab.key ? "bg-ink text-paper" : "bg-white text-ink"}`}>
          {tab.label}
        </button>
      ))}
    </div>
  );
}
