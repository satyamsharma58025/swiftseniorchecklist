import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth/next";
import { z } from "zod";

import { authOptions } from "@/auth";
import { managerAuthorizationError } from "@/lib/admin-api-auth";
import { prisma } from "@/lib/prisma";
import { createEmployee } from "@/lib/services/employee-service";

const bodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(30).nullable().optional(),
  department: z.string().trim().min(1).max(120),
  designation: z.string().trim().min(1).max(120),
  supervisorId: z.string().trim().min(1).nullable().optional(),
  plantHeadId: z.string().trim().min(1).nullable().optional(),
  active: z.boolean().optional(),
});

export async function POST(request: Request) {
  const authorizationError = await managerAuthorizationError();
  if (authorizationError) return authorizationError;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_BODY", message: parsed.error.issues[0]?.message ?? "Invalid employee details." }, { status: 400 });
  }

  const session = await getServerSession(authOptions);
  if (!session?.user.id) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const employee = await createEmployee(prisma, session.user.id, parsed.data);
    revalidatePath("/admin/tasks");
    return NextResponse.json(employee, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "EMPLOYEE_NAME_EXISTS") {
      return NextResponse.json({ error: "EMPLOYEE_NAME_EXISTS", message: "An employee with this name already exists." }, { status: 409 });
    }
    if (error instanceof Error && error.message === "Invalid Indian mobile number") {
      return NextResponse.json({ error: "INVALID_PHONE", message: error.message }, { status: 400 });
    }
    throw error;
  }
}
