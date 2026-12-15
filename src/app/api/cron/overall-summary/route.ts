import { NextResponse } from "next/server";

import { dateKey } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { runCronJob } from "@/lib/cron";

export async function GET(request: Request) {
  const url = new URL(request.url);

  return runCronJob(request, "overall-summary", url.searchParams.get("date"), async (runDate) => {
    const groups = await prisma.dailyChecklistItem.groupBy({
      by: ["status", "escalated"],
      where: { date: runDate },
      _count: { _all: true },
    });
    const summary = groups.reduce(
      (counts, group) => {
        const count = group._count._all;
        counts.total += count;
        if (group.status === "PENDING") counts.pending += count;
        if (group.status === "DONE") counts.done += count;
        if (group.status === "NOT_DONE") counts.notDone += count;
        if (group.escalated) counts.escalated += count;
        return counts;
      },
      { total: 0, pending: 0, done: 0, notDone: 0, escalated: 0 },
    );

    return NextResponse.json({
      runDate: dateKey(runDate),
      summary,
    });
  });
}
