import type { DailyHealth } from "@/lib/health";
import Link from "next/link";

export function SystemStatusCard({
  health,
  syncTime,
  heartbeatAge,
  readiness,
  inactiveTasks,
}: {
  health: DailyHealth | null;
  syncTime: string | null;
  heartbeatAge: number | null;
  readiness?: { ready: number; blocked: number };
  inactiveTasks?: number;
}) {
  if (!health) {
    return (
      <div className="neo-border bg-white p-5 neo-shadow-sm">
        <p className="text-[10px] font-black uppercase tracking-[0.24em] text-ink/70">System status</p>
        <h2 className="brand-display mt-2 text-2xl text-ink">Daily health</h2>
        <p className="mt-2 text-sm font-bold text-ink">Status unavailable</p>
        {readiness ? (
          <Link href="/admin/readiness" className="neo-border mt-4 flex justify-between bg-cyber-cyan p-3 font-bold text-ink">
            <span>Tomorrow readiness</span>
            <span>{readiness.ready} ready / {readiness.blocked} blocked</span>
          </Link>
        ) : null}
        {typeof inactiveTasks === "number" ? (
          <Link href="/admin/tasks?inactiveOnly=true&tab=master" className="neo-border mt-4 flex justify-between bg-sun-yellow p-3 font-bold text-ink">
            <span>Inactive tasks</span>
            <span>{inactiveTasks}</span>
          </Link>
        ) : null}
      </div>
    );
  }

  const statusTone = health.status === "DOWN"
    ? "bg-hot-pink text-ink"
    : health.status === "DEGRADED"
      ? "bg-sun-yellow text-ink"
      : "bg-brand-green text-ink";

  return (
    <div className="neo-border bg-white p-5 neo-shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.24em] text-ink/70">System status</p>
          <h2 className="brand-display mt-2 text-2xl text-ink">Daily health</h2>
        </div>
        <span className={`sticker ${statusTone}`}>{health.status}</span>
      </div>

      <div className="mt-4 space-y-2 text-sm text-ink/80">
        {readiness ? (
          <Link href="/admin/readiness" className="neo-border flex items-center justify-between bg-cyber-cyan p-3 font-bold text-ink">
            <span>Tomorrow readiness</span>
            <span>{readiness.ready} ready / {readiness.blocked} blocked</span>
          </Link>
        ) : null}
        {typeof inactiveTasks === "number" ? (
          <Link href="/admin/tasks?inactiveOnly=true&tab=master" className="neo-border flex items-center justify-between bg-sun-yellow p-3 font-bold text-ink">
            <span>Inactive tasks</span>
            <span>{inactiveTasks}</span>
          </Link>
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <span className="font-bold">Last daily sync</span>
          <span>{syncTime ?? "Not yet"}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="font-bold">Apps Script age</span>
          <span>{heartbeatAge === null ? "Unknown" : `${heartbeatAge} min`}</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {(["MORNING", "EVENING"] as const).map((slot) => {
            const counts = health.slots[slot];
            return (
              <div key={slot} className="neo-border bg-paper p-3">
                <p className="text-[10px] font-black uppercase tracking-[0.16em] text-ink/70">{slot}</p>
                <p className="mt-2 font-bold text-ink">{counts.sent} / {counts.expected}</p>
              </div>
            );
          })}
        </div>
      </div>

      {health.reasons.length ? (
        <ul className="mt-4 space-y-2 text-sm text-ink/80">
          {health.reasons.map((reason) => (
            <li key={reason} className="list-disc pl-5">{reason}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
