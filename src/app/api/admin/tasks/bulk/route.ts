import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { z } from "zod";

import { authOptions } from "@/auth";
import { managerAuthorizationError } from "@/lib/admin-api-auth";
import { prisma } from "@/lib/prisma";
import { bulkEditTasks } from "@/lib/services/task-admin-service";

const bulkSchema = z.object({
  taskIds: z.array(z.string().trim().min(1)).min(1),
  operation: z.enum(["ACTIVATE", "DEACTIVATE", "CHANGE_SCHEDULE"]),
  expectedUpdatedAt: z.record(z.string(), z.string()),
  cadence: z.enum(["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]).optional(),
  scheduleDetail: z.string().trim().max(100).nullable().optional(),
}).superRefine((value, context) => {
  if (value.operation === "CHANGE_SCHEDULE" && !value.cadence) {
    context.addIssue({
      code: "custom",
      message: "Cadence is required for CHANGE_SCHEDULE.",
      path: ["cadence"],
    });
  }
});

export async function POST(request: Request) {
  const authorizationError = await managerAuthorizationError();
  if (authorizationError) return authorizationError;

  const parsed = bulkSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({
      error: "INVALID_BODY",
      message: parsed.error.issues[0]?.message ?? "Invalid bulk task request.",
    }, { status: 400 });
  }

  const session = await getServerSession(authOptions);
  if (!session?.user.id) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const result = await bulkEditTasks(prisma, session.user.id, parsed.data);
  if ("error" in result) {
    if (result.error === "STALE_TASK") {
      return NextResponse.json({ error: "STALE_TASK", message: "One or more tasks changed; reload and retry." }, { status: 409 });
    }
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, changed: result.changed });
}
