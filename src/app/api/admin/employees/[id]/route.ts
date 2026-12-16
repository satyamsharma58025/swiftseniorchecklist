import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth/next";
import { z } from "zod";

import { authOptions } from "@/auth";
import { managerAuthorizationError } from "@/lib/admin-api-auth";
import { prisma } from "@/lib/prisma";
import { updateEmployee } from "@/lib/services/employee-service";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  department: z.string().trim().min(1).max(120).optional(),
  designation: z.string().trim().min(1).max(120).optional(),
  supervisorId: z.string().trim().min(1).nullable().optional(),
  plantHeadId: z.string().trim().min(1).nullable().optional(),
  active: z.boolean().optional(),
  reason: z.string().trim().max(300).optional(),
}).refine((value) => Object.keys(value).length > 0, "At least one field is required.");

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authorizationError = await managerAuthorizationError();
  if (authorizationError) return authorizationError;

  const { id } = await params;
  const employee = await prisma.employee.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      active: true,
      taskMasters: { select: { id: true } },
    },
  });
  if (!employee) return NextResponse.json({ error: "EMPLOYEE_NOT_FOUND" }, { status: 404 });

  const taskIds = employee.taskMasters.map((task) => task.id);
  const checklistItems = await prisma.dailyChecklistItem.findMany({
    where: { taskMasterId: { in: taskIds } },
    select: { id: true },
  });
  const checklistItemIds = checklistItems.map((item) => item.id);
  const [queueItems, reassignments, activityLogs, escalationLogs, notificationLogs, dispatchLogs] = await Promise.all([
    prisma.assignmentQueueItem.count({ where: { OR: [{ employeeId: id }, { taskMasterId: { in: taskIds } }] } }),
    prisma.reassignment.count({ where: { OR: [{ taskMasterId: { in: taskIds } }, { previousEmployeeId: id }, { newEmployeeId: id }] } }),
    prisma.activityLog.count({ where: { checklistItemId: { in: checklistItemIds } } }),
    prisma.escalationLog.count({ where: { checklistItemId: { in: checklistItemIds } } }),
    prisma.notificationLog.count({ where: { checklistItemId: { in: checklistItemIds } } }),
    prisma.dispatchLog.count({ where: { employeeId: id } }),
  ]);

  return NextResponse.json({
    name: employee.name,
    tasks: taskIds.length,
    checklistItems: checklistItems.length,
    queueItems,
    reassignments,
    activityLogs,
    escalationLogs,
    notificationLogs,
    dispatchLogs,
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authorizationError = await managerAuthorizationError();
  if (authorizationError) return authorizationError;

  const { id } = await params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_BODY", message: parsed.error.issues[0]?.message ?? "Invalid employee details." }, { status: 400 });
  }

  const session = await getServerSession(authOptions);
  if (!session?.user.id) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const result = await updateEmployee(prisma, id, session.user.id, parsed.data, parsed.data.reason);
    if (!result) {
      return NextResponse.json({ error: "EMPLOYEE_NOT_FOUND" }, { status: 404 });
    }
    revalidatePath("/admin/tasks");
    return NextResponse.json({ ok: true, employee: result.employee, propagated: result.propagated });
  } catch (error) {
    if (error instanceof Error && error.message === "Invalid Indian mobile number") {
      return NextResponse.json({ error: "INVALID_PHONE", message: error.message }, { status: 400 });
    }
    throw error;
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authorizationError = await managerAuthorizationError();
  if (authorizationError) return authorizationError;

  const { id } = await params;

  const existing = await prisma.employee.findUnique({
    where: { id },
    include: {
      taskMasters: { select: { id: true } },
    },
  });

  if (!existing) {
    return NextResponse.json({ error: "EMPLOYEE_NOT_FOUND" }, { status: 404 });
  }

  const taskIds = existing.taskMasters.map((task) => task.id);

  await prisma.$transaction(async (tx) => {
    await tx.reassignment.deleteMany({
      where: { OR: [{ previousEmployeeId: id }, { newEmployeeId: id }] },
    });
    if (taskIds.length > 0) {
      const checklistItems = await tx.dailyChecklistItem.findMany({
        where: { taskMasterId: { in: taskIds } },
        select: { id: true },
      });
      const checklistItemIds = checklistItems.map((item) => item.id);

      if (checklistItemIds.length > 0) {
        await tx.activityLog.deleteMany({ where: { checklistItemId: { in: checklistItemIds } } });
        await tx.escalationLog.deleteMany({ where: { checklistItemId: { in: checklistItemIds } } });
        await tx.notificationLog.deleteMany({ where: { checklistItemId: { in: checklistItemIds } } });
      }

      await tx.dailyChecklistItem.deleteMany({ where: { taskMasterId: { in: taskIds } } });
      await tx.assignmentQueueItem.deleteMany({ where: { OR: [{ employeeId: id }, { taskMasterId: { in: taskIds } }] } });
      await tx.taskPause.deleteMany({ where: { taskMasterId: { in: taskIds } } });
      await tx.reassignment.deleteMany({ where: { taskMasterId: { in: taskIds } } });
      await tx.taskMasterChange.deleteMany({ where: { taskMasterId: { in: taskIds } } });
      await tx.taskMaster.deleteMany({ where: { id: { in: taskIds } } });
    }

    await tx.assignmentQueueItem.deleteMany({ where: { employeeId: id } });
    await tx.dispatchLog.deleteMany({ where: { employeeId: id } });
    await tx.employee.updateMany({ where: { supervisorId: id }, data: { supervisorId: null } });
    await tx.employee.updateMany({ where: { plantHeadId: id }, data: { plantHeadId: null } });
    await tx.employee.delete({ where: { id } });
  });

  revalidatePath("/admin/tasks");
  return NextResponse.json({ ok: true });
}
