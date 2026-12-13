import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { z } from "zod";

import { authOptions } from "@/auth";
import { managerAuthorizationError } from "@/lib/admin-api-auth";
import { prisma } from "@/lib/prisma";
import { runOnboarding } from "@/lib/services/onboarding-service";
import { consumeRateLimit, requestKey } from "@/lib/rate-limit";

const taskSchema = z.object({
  lineNumber: z.number().int().positive(),
  description: z.string().trim().min(1).max(500),
  cadence: z.enum(["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "AS_REQUIRED", "CONFIRM"]),
  frequencyText: z.string().max(100),
  scheduleDetail: z.string().nullable(),
});

const employeeSchema = z.object({
  sheetName: z.string(),
  sourceName: z.string().trim().min(1),
  nameCell: z.string(),
  phone: z.string().trim().max(30).optional(),
  matchEmployeeId: z.string().optional(),
  matchStatus: z.enum(["exact", "fuzzy", "create"]).optional(),
  confirmMatch: z.boolean().optional(),
  tasks: z.array(taskSchema),
});

const bodySchema = z.object({
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  employees: z.array(employeeSchema).min(1),
});

export async function POST(request: Request) {
  const authorizationError = await managerAuthorizationError();
  if (authorizationError) return authorizationError;
  if (!consumeRateLimit(`onboarding-activate:${requestKey(request)}`, 10, 60_000)) {
    return NextResponse.json({ error: "RATE_LIMITED", message: "Too many activation attempts." }, { status: 429 });
  }
  const session = await getServerSession(authOptions);
  if (!session?.user.id) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_BODY", message: parsed.error.issues[0]?.message ?? "Invalid onboarding payload." }, { status: 400 });
  }

  try {
    const result = await runOnboarding(prisma, session.user.id, parsed.data.targetDate, parsed.data.employees);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Onboarding failed.";
    if (message.startsWith("TODO_CONFIRM")) {
      return NextResponse.json({ error: "TODO_CONFIRM", message }, { status: 400 });
    }
    if (message.startsWith("AMBIGUOUS_EMPLOYEE")) {
      return NextResponse.json({ error: "AMBIGUOUS_EMPLOYEE", message }, { status: 409 });
    }
    if (message.startsWith("Task code collision")) {
      return NextResponse.json({ error: "TASK_CODE_COLLISION", message }, { status: 409 });
    }
    throw error;
  }
}
