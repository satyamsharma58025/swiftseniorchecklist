import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";

import { authOptions } from "@/auth";
import { prisma } from "@/lib/prisma";
import { normalizeLoginId, updateOwnProfileSchema } from "@/lib/user-admin";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user.id) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const parsed = updateOwnProfileSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({
      error: "INVALID_BODY",
      message: parsed.error.issues[0]?.message ?? "Invalid profile details.",
    }, { status: 400 });
  }

  const email = normalizeLoginId(parsed.data.loginId);
  const conflict = await prisma.user.findFirst({
    where: { email, id: { not: session.user.id } },
    select: { id: true },
  });
  if (conflict) return NextResponse.json({ error: "USER_EXISTS", message: "That user id is already taken." }, { status: 409 });

  const user = await prisma.user.update({
    where: { id: session.user.id },
    data: { name: parsed.data.name, email },
    select: { id: true, name: true, email: true, role: true },
  });

  return NextResponse.json({ ok: true, user: { ...user, loginId: user.email } });
}
