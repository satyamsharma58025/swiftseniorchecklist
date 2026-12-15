import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { z } from "zod";

import { authOptions } from "@/auth";
import { managerAuthorizationError } from "@/lib/admin-api-auth";
import { prisma } from "@/lib/prisma";
import { bulkUpdateEmployeeDesignations } from "@/lib/services/employee-service";

const bodySchema = z.object({
  updates: z.array(z.object({
    id: z.string().trim().min(1),
    designation: z.string().trim().min(1).max(120),
  })).min(1).max(200).refine(
    (updates) => new Set(updates.map((update) => update.id)).size === updates.length,
    "Each employee can appear only once.",
  ),
});

export async function PATCH(request: Request) {
  const authorizationError = await managerAuthorizationError();
  if (authorizationError) return authorizationError;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({
      error: "INVALID_BODY",
      message: parsed.error.issues[0]?.message ?? "Invalid designation updates.",
    }, { status: 400 });
  }

  const session = await getServerSession(authOptions);
  if (!session?.user.id) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const result = await bulkUpdateEmployeeDesignations(prisma, session.user.id, parsed.data.updates);
  if ("error" in result) {
    const status = result.error === "EMPLOYEE_NOT_FOUND" ? 404 : 409;
    return NextResponse.json({ error: result.error }, { status });
  }

  return NextResponse.json(result);
}
