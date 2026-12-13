import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";

import { authOptions } from "@/auth";
import { prisma } from "@/lib/prisma";
import { editTaskSchema } from "@/lib/task-schedule";
import { editTask } from "@/lib/services/task-admin-service";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/manager/tasks/:id - a manager edits a recurring task (what it is, how often, from/until when).
 *
 * Rules:
 * - Manager only. Task code and owner are not editable here (owner changes go through Reassignments).
 * - One-off tasks created from the Queue page are not recurring tasks and cannot be edited here.
 * - Checklists that are already built are snapshots and are never rewritten; an edit applies to days not yet generated.
 * - A schedule change stamps scheduleEffectiveFrom so catch-up never reaches back before the edit.
 * - Every change writes an audit row in the same transaction.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  if (session.user.role !== "MANAGER") {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const { id } = await params;
  const parsed = editTaskSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_BODY", message: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }
  const input = parsed.data;

  const result = await editTask(prisma, id, session.user.id, input);
  if ("error" in result) {
    const status = result.error === "TASK_NOT_FOUND" ? 404 : result.error === "ONE_OFF_TASK" ? 409 : result.error === "STALE_TASK" ? 409 : 400;
    const message = result.error === "ONE_OFF_TASK"
      ? "One-off queue tasks cannot be edited here"
      : result.error === "STALE_TASK"
        ? "This task was changed by someone else. Reload and try again"
        : result.error === "NEVER_DUE"
          ? "With these settings the task would never be due. Check the schedule and the start and end dates"
          : "Task not found";
    return NextResponse.json({ error: result.error, message }, { status });
  }
  return NextResponse.json(result);
}
