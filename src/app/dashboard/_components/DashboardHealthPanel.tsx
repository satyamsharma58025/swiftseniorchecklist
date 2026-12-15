import { unstable_cache } from "next/cache";

import { SystemStatusCard } from "@/components/SystemStatusCard";
import { buildDailyHealth, heartbeatAgeMinutes } from "@/lib/health";
import { loadDailyHealthInput } from "@/lib/health-queries";
import { dbDate, istDateKey, addDays } from "@/lib/dates";
import { loadReadinessRows } from "@/lib/readiness";

const loadDashboardHealth = unstable_cache(
  async (dateKey: string) => buildDailyHealth(await loadDailyHealthInput(dbDate(dateKey))),
  ["dashboard-health"],
  { revalidate: 30 },
);

const loadDashboardReadiness = unstable_cache(
  async (dateKey: string) => loadReadinessRows(dateKey),
  ["dashboard-readiness"],
  { revalidate: 30 },
);

export function DashboardHealthSkeleton() {
  return (
    <div className="neo-border bg-white p-5 neo-shadow-sm" aria-label="Loading daily health">
      <div className="h-3 w-28 bg-ink/15" />
      <div className="mt-3 h-7 w-40 bg-ink/15" />
      <div className="mt-5 space-y-3">
        <div className="h-12 bg-paper" />
        <div className="h-12 bg-paper" />
        <div className="h-20 bg-paper" />
      </div>
      <p className="sr-only">Loading system health…</p>
    </div>
  );
}

export async function DashboardHealthPanel({
  today,
  inactiveTasks,
}: {
  today: string;
  inactiveTasks: number;
}) {
  const tomorrow = istDateKey(addDays(dbDate(today), 1));
  const [healthResult, readinessResult] = await Promise.all([
    loadDashboardHealth(today).then(
      (health) => ({ ok: true as const, health }),
      (error) => {
        console.error("Dashboard health load failed.", error);
        return { ok: false as const, health: null };
      },
    ),
    loadDashboardReadiness(tomorrow).then(
      (rows) => ({
        ok: true as const,
        summary: {
          ready: rows.filter((row) => row.ready).length,
          blocked: rows.filter((row) => !row.ready).length,
        },
      }),
      (error) => {
        console.error("Dashboard readiness load failed.", error);
        return { ok: false as const, summary: undefined };
      },
    ),
  ]);

  const health = healthResult.health;
  const syncTime = health?.generation.lastDailySyncAt?.toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  });
  const heartbeatAge = heartbeatAgeMinutes(new Date(), health?.intake.appsScript.latestHeartbeatAt ?? null);

  return (
    <SystemStatusCard
      health={health}
      syncTime={syncTime ?? null}
      heartbeatAge={heartbeatAge}
      readiness={readinessResult.summary}
      inactiveTasks={inactiveTasks}
    />
  );
}
