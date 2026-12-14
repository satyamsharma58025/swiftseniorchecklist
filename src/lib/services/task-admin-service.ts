import type { Prisma, PrismaClient } from "@prisma/client";

import { validateScheduleDetail, type Cadence } from "@/lib/cadence";
import { addDays, dbDate, istDateKey } from "@/lib/dates";
import { applyFrequencyPolicy } from "@/lib/domain/frequency-policy";
import { taskActiveUpdateData } from "@/lib/task-activation";
import { logServiceCall } from "@/lib/structured-logging";
import {
  diffTask,
  isOneOffTaskCode,
  needsEffectiveFrom,
  nextDueDates,
  type TaskSnapshot,
} from "@/lib/task-schedule";

type TaskDatabase = Pick<
  PrismaClient,
  "$transaction" | "taskMaster" | "taskMasterChange" | "dailyChecklistItem" | "employee" | "assignmentQueueItem"
>;

class StaleTaskError extends Error {}

export type BulkTaskEditInput = {
  taskIds: string[];
  operation: "ACTIVATE" | "DEACTIVATE" | "CHANGE_SCHEDULE";
  expectedUpdatedAt: Record<string, string>;
  cadence?: Cadence;
  scheduleDetail?: string | null;
};

export async function createTask(
  database: TaskDatabase,
  actorUserId: string,
  input: {
    taskCode: string;
    employeeId: string;
    taskDescription: string;
    cadence: "DAILY" | "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";
    scheduleDetail: string | null;
    priority: "HIGH" | "MEDIUM" | "LOW";
  },
) {
  const employee = await database.employee.findUnique({ where: { id: input.employeeId }, select: { id: true, active: true } });
  if (!employee) return { error: "EMPLOYEE_NOT_FOUND" as const };
  if (!employee.active) return { error: "EMPLOYEE_INACTIVE" as const };
  if (await database.taskMaster.findUnique({ where: { taskCode: input.taskCode }, select: { id: true } })) {
    return { error: "TASK_CODE_EXISTS" as const };
  }

  const today = dbDate(istDateKey());
  const [latestChecklist, latestQueue] = await Promise.all([
    database.dailyChecklistItem.findFirst({ where: { date: { gte: today } }, orderBy: { date: "desc" }, select: { date: true } }),
    database.assignmentQueueItem.findFirst({ where: { date: { gte: today }, locked: true }, orderBy: { date: "desc" }, select: { date: true } }),
  ]);
  const latest = [latestChecklist?.date, latestQueue?.date].filter((date): date is Date => Boolean(date)).sort((a, b) => b.getTime() - a.getTime())[0];
  const startsOn = latest ? new Date(latest.getTime() + 24 * 60 * 60 * 1000) : today;

  const task = await database.$transaction(async (tx) => {
    const created = await tx.taskMaster.create({
      data: {
        taskCode: input.taskCode,
        employeeId: input.employeeId,
        taskDescription: input.taskDescription,
        cadence: input.cadence,
        scheduleDetail: input.scheduleDetail,
        priority: input.priority,
        active: true,
        startDate: startsOn,
        escalationThreshold: 2,
      },
      include: { employee: { select: { name: true } } },
    });
    await tx.taskMasterChange.create({
      data: {
        taskMasterId: created.id,
        actorUserId,
        changes: {
          created: {
            from: null,
            to: {
              taskCode: created.taskCode,
              employeeId: created.employeeId,
              taskDescription: created.taskDescription,
              cadence: created.cadence,
            },
          },
        },
        reason: "Task created from admin",
      },
    });
    return created;
  });
  return { task, startsOn };
}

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
  const started = Date.now();
  try {
  const existing = await database.taskMaster.findUnique({ where: { id } });
  if (!existing) {
    logServiceCall({ service: "task.edit", actorUserId, entityIds: [id], durationMs: Date.now() - started, outcome: "failed", errorCode: "TASK_NOT_FOUND" });
    return { error: "TASK_NOT_FOUND" as const };
  }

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
  if (Object.keys(diff).length === 0) {
    logServiceCall({ service: "task.edit", actorUserId, entityIds: [id], durationMs: Date.now() - started, outcome: "success", counts: { updated: 0 } });
    return { ok: true as const, unchanged: true as const };
  }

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

  const result = {
    ok: true as const,
    changed: Object.keys(diff),
    updatedAt: fresh?.updatedAt.toISOString() ?? null,
    todayAlreadyBuilt: todayChecklistCount > 0,
    nextDue: nextDueDates(after, todayKey, 3),
  };
  logServiceCall({ service: "task.edit", actorUserId, entityIds: [id], durationMs: Date.now() - started, outcome: "success", counts: { updated: 1 } });
  return result;
  } catch (error) {
    logServiceCall({ service: "task.edit", actorUserId, entityIds: [id], durationMs: Date.now() - started, outcome: "failed", errorCode: error instanceof Error ? error.message : "UNKNOWN" });
    throw error;
  }
}

export async function bulkEditTasks(
  database: TaskDatabase,
  actorUserId: string,
  input: BulkTaskEditInput,
) {
  const uniqueIds = [...new Set(input.taskIds)];
  if (!uniqueIds.length) return { error: "NO_TASKS" as const };
  const existing = await database.taskMaster.findMany({
    where: { id: { in: uniqueIds } },
    select: {
      id: true,
      taskCode: true,
      employeeId: true,
      taskDescription: true,
      cadence: true,
      scheduleDetail: true,
      active: true,
      scheduleEffectiveFrom: true,
      updatedAt: true,
      employee: { select: { name: true, active: true } },
    },
  });
  if (existing.length !== uniqueIds.length) return { error: "TASK_NOT_FOUND" as const };
  for (const task of existing) {
    if (task.updatedAt.toISOString() !== input.expectedUpdatedAt[task.id]) {
      return { error: "STALE_TASK" as const };
    }
  }

  const todayKey = istDateKey();
  const tomorrowKey = istDateKey(addDays(istDateKey(), 1));
  const updates = existing.map((task) => {
    if (input.operation === "ACTIVATE") {
      if (task.taskCode.startsWith("MANUAL-")) return { error: "MANUAL_TASK" as const };
      if (!task.employee.active) return { error: "EMPLOYEE_INACTIVE" as const };
      const policy = applyFrequencyPolicy({
        employeeName: task.employee.name,
        description: task.taskDescription,
        statedCadence: task.cadence,
        statedScheduleDetail: task.scheduleDetail,
      });
      if (policy.cadence === "NEEDS_DATE") return { error: "NEEDS_DATE" as const };
      return {
        task,
        cadence: policy.cadence,
        scheduleDetail: policy.scheduleDetail,
        active: true,
        scheduleEffectiveFrom: dbDate(tomorrowKey),
        reason: policy.defaulted
          ? `Bulk task update | default frequency applied: ${policy.cadence}/${policy.scheduleDetail ?? "no-detail"}`
          : "Bulk task update",
      };
    }
    if (input.operation === "DEACTIVATE") {
      return {
        task,
        cadence: task.cadence,
        scheduleDetail: task.scheduleDetail,
        active: false,
        scheduleEffectiveFrom: task.scheduleEffectiveFrom,
        reason: "Bulk task update",
      };
    }
    if (!input.cadence || !validateScheduleDetail(input.cadence, input.scheduleDetail).valid) {
      return { error: "INVALID_SCHEDULE" as const };
    }
    return {
      task,
      cadence: input.cadence,
      scheduleDetail: input.scheduleDetail ?? null,
      active: task.active,
      scheduleEffectiveFrom: dbDate(todayKey),
      reason: "Bulk task update",
    };
  });
  const error = updates.find((update) => "error" in update);
  if (error && "error" in error) return { error: error.error };

  try {
    await database.$transaction(async (tx) => {
      for (const update of updates) {
        if ("error" in update) continue;
        const { task } = update;
        const updated = await tx.taskMaster.updateMany({
          where: { id: task.id, updatedAt: task.updatedAt },
          data: {
            cadence: update.cadence,
            scheduleDetail: update.scheduleDetail,
            active: update.active,
            scheduleEffectiveFrom: update.scheduleEffectiveFrom,
          },
        });
        if (updated.count !== 1) throw new StaleTaskError();
        await tx.taskMasterChange.create({
          data: {
            taskMasterId: task.id,
            actorUserId,
            changes: {
              active: { from: task.active, to: update.active },
              cadence: { from: task.cadence, to: update.cadence },
              scheduleDetail: { from: task.scheduleDetail, to: update.scheduleDetail },
            } as Prisma.InputJsonObject,
            reason: update.reason,
          },
        });
      }
    });
  } catch (caught) {
    if (caught instanceof StaleTaskError) return { error: "STALE_TASK" as const };
    throw caught;
  }
  return { ok: true as const, changed: updates.length };
}
