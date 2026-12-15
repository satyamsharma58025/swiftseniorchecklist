import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";

import { authOptions } from "@/auth";
import { prisma } from "@/lib/prisma";
import { normalizeLoginId, updateUserSchema } from "@/lib/user-admin";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (session.user.role !== "MANAGER") return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });

  const parsed = updateUserSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({
      error: "INVALID_BODY",
      message: parsed.error.issues[0]?.message ?? "Invalid user details.",
    }, { status: 400 });
  }

  const { id } = await params;
  const existing = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true },
  });
  if (!existing) return NextResponse.json({ error: "USER_NOT_FOUND" }, { status: 404 });

  const email = normalizeLoginId(parsed.data.loginId);
  const conflict = await prisma.user.findFirst({
    where: { email, id: { not: id } },
    select: { id: true },
  });
  if (conflict) return NextResponse.json({ error: "USER_EXISTS", message: "That user id is already taken." }, { status: 409 });

  const passwordHash = parsed.data.password
    ? await bcrypt.hash(parsed.data.password, 12)
    : undefined;

  const user = await prisma.user.update({
    where: { id },
    data: {
      name: parsed.data.name,
      email,
      role: parsed.data.role,
      phone: parsed.data.phone || null,
      passwordHash,
      passwordResetRequestedAt: passwordHash ? null : undefined,
    },
    select: { id: true, name: true, email: true, role: true, phone: true, passwordResetRequestedAt: true },
  });

  return NextResponse.json({ ok: true, user: { ...user, loginId: user.email } });
}
