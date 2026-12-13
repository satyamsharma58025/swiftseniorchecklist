import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { z } from "zod";

import { authOptions } from "@/auth";
import { managerAuthorizationError } from "@/lib/admin-api-auth";
import { prisma } from "@/lib/prisma";
import { revertOnboarding } from "@/lib/services/onboarding-service";

const bodySchema = z.object({ idempotencyKey: z.string().min(1) });

export async function POST(request: Request) {
  const authorizationError = await managerAuthorizationError();
  if (authorizationError) return authorizationError;
  const session = await getServerSession(authOptions);
  if (!session?.user.id) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 });
  }
  const result = await revertOnboarding(prisma, parsed.data.idempotencyKey, session.user.id);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }
  return NextResponse.json(result);
}
