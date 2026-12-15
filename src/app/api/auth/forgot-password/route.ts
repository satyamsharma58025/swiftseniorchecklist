import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { forgotPasswordSchema, normalizeLoginId } from "@/lib/user-admin";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const parsed = forgotPasswordSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({
      error: "INVALID_BODY",
      message: parsed.error.issues[0]?.message ?? "Invalid user id.",
    }, { status: 400 });
  }

  await prisma.user.updateMany({
    where: { email: normalizeLoginId(parsed.data.loginId) },
    data: { passwordResetRequestedAt: new Date() },
  });

  return NextResponse.json({
    ok: true,
    message: "If this user id exists, the reset request has been sent to an administrator.",
  });
}
