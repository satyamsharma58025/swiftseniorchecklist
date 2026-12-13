import type { PrismaClient } from "@prisma/client";

import { dbDate, istDateKey } from "@/lib/dates";
import { taskActiveUpdateData } from "@/lib/task-activation";
import {
  diffTask,
  isOneOffTaskCode,
  needsEffectiveFrom,
  nextDueDates,
  type TaskSnapshot,
} from "@/lib/task-schedule";

type TaskDatabase = Pick<PrismaClient, "$transaction" | "taskMaster" | "taskMasterChange" | "dailyChecklistItem">;

class StaleTaskError extends Error {}

export async function editTask(
  database: TaskDatabase,
  id: string,
  actorUserId: string,
  input: {
    expectedUpdatedAt: string;
    taskDescription: string;
    cadence: "DAILY" | "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";
    scheduleDetail: string | null;
    priority: "HIGH" | "MEDIUM" | "LOW";
    escalationThreshold: number;
    startDate: string | null;
    endDate: string | null;
    category: string | null;
    notes: string | null;
    active: boolean;
    reason: string | null;
  },
) {
  const existing = await database.taskMaster.findUnique({ where: { id } });
  if (!existing) return { error: "TASK_NOT_FOUND" as const };
  if (isOneOffTaskCode(existing.taskCode)) return { error: "ONE_OFF_TASK" as const };
  if (existing.updatedAt.toISOString() !== input.expectedUpdatedAt) return { error: "STALE_TASK" as const };

  const before: TaskSnapshot = {
    taskDescription: existing.taskDescription,
    cadence: existing.cadence,
    scheduleDetail: existing.scheduleDetail ?? null,
    priority: existing.priority,
    escalationThreshold: existing.escalationThreshold,
    startDate: existing.startDate ? existing.startDate.toISOString().slice(0, 10) : null,
    endDate: existing.endDate ? existing.endDate.toISOString().slice(0, 10) : null,
    category: existing.category ?? null,
    notes: existing.notes ?? null,
    active: existing.active,
  };
  const after: TaskSnapshot = {
    taskDescription: input.taskDescription,
    cadence: input.cadence,
    scheduleDetail: input.scheduleDetail,
    priority: input.priority,
    escalationThreshold: input.escalationThreshold,
    startDate: input.startDate,
    endDate: input.endDate,
    category: input.category,
    notes: input.notes,
    active: input.active,
  };
  const diff = diffTask(before, after);
  if (Object.keys(diff).length === 0) return { ok: true as const, unchanged: true as const };

  const todayKey = istDateKey();
  if (after.active && nextDueDates(after, todayKey, 1).length === 0) {
    return { error: "NEVER_DUE" as const };
  }

  const data = {
    taskDescription: after.taskDescription,
    cadence: after.cadence,
    scheduleDetail: after.scheduleDetail,
    priority: after.priority,
    escalationThreshold: after.escalationThreshold,
    startDate: after.startDate ? dbDate(after.startDate) : null,
    endDate: after.endDate ? dbDate(after.endDate) : null,
    category: after.category,
    notes: after.notes,
    ...taskActiveUpdateData(before.active, after.active, todayKey),
    ...(needsEffectiveFrom(diff) && diff.active?.to !== true ? { scheduleEffectiveFrom: dbDate(todayKey) } : {}),
  };

  try {
    await database.$transaction(async (tx) => {
      const updated = await tx.taskMaster.updateMany({ where: { id, updatedAt: existing.updatedAt }, data });
      if (updated.count !== 1) throw new StaleTaskError();
      await tx.taskMasterChange.create({
        data: { taskMasterId: id, actorUserId, changes: diff, reason: input.reason },
      });
    });
  } catch (error) {
    if (error instanceof StaleTaskError) return { error: "STALE_TASK" as const };
    throw error;
  }

  const [fresh, todayChecklistCount] = await Promise.all([
    database.taskMaster.findUnique({ where: { id }, select: { updatedAt: true } }),
    database.dailyChecklistItem.count({ where: { date: dbDate(todayKey) } }),
  ]);

  return {
    ok: true as const,
    changed: Object.keys(diff),
    updatedAt: fresh?.updatedAt.toISOString() ?? null,
    todayAlreadyBuilt: todayChecklistCount > 0,
    nextDue: nextDueDates(after, todayKey, 3),
  };
}
