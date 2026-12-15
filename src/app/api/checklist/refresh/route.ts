import { NextResponse } from "next/server";

import { dbDate } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const date = new URL(request.url).searchParams.get("date");
  if (!date) return NextResponse.json({ error: "DATE_REQUIRED" }, { status: 400 });

  let targetDate: Date;
  try {
    targetDate = dbDate(date);
  } catch {
    return NextResponse.json({ error: "INVALID_DATE" }, { status: 400 });
  }

  const latest = await prisma.dailyChecklistItem.findFirst({
    where: { date: targetDate },
    orderBy: { updatedAt: "desc" },
    select: { updatedAt: true },
  });

  return NextResponse.json({
    latestUpdatedAt: latest?.updatedAt.toISOString() ?? null,
  });
}
