import type { Prisma, PrismaClient } from "@prisma/client";

import { toWhatsAppNumber } from "@/lib/business-logic";
import type { Cadence } from "@/lib/cadence";
import { applyFrequencyPolicy, type FrequencyPolicyResult } from "@/lib/domain/frequency-policy";
import { dateKey, dbDate } from "@/lib/dates";
import {
  rollbackRowsToRemove,
  type RollbackChecklistSnapshot,
  type RollbackQueueSnapshot,
} from "@/lib/sow-activation-batch";
import { taskActiveUpdateData } from "@/lib/task-activation";

export type BulkActivationTaskSnapshot = {
  id: string;
  taskCode: string;
  taskDescription: string;
  cadence: Cadence;
  scheduleDetail: string | null;
  active: boolean;
  scheduleEffectiveFrom: Date | null;
  startDate: Date | null;
  endDate: Date | null;
  updatedAt: Date;
  employeeId: string;
  employeeName: string;
  employeeActive: boolean;
  employeePhone: string | null;
};

export type BulkActivationPlanItem = {
  task: BulkActivationTaskSnapshot;
  policy: FrequencyPolicyResult;
  skipReason: "MANUAL_TASK" | "EMPLOYEE_INACTIVE" | "NEEDS_DATE" | null;
  phoneWarning: boolean;
};

export type BulkActivationPlan = {
  items: BulkActivationPlanItem[];
  activatable: BulkActivationPlanItem[];
  skipped: BulkActivationPlanItem[];
};

type ActivationDatabase = Pick<PrismaClient, "$transaction" | "taskMaster" | "taskMasterChange">;
type ActivationTransaction = Pick<Prisma.TransactionClient, "taskMaster" | "taskMasterChange">;

function isManualTask(taskCode: string): boolean {
  return taskCode.startsWith("MANUAL-");
}

export function buildBulkActivationPlan(tasks: readonly BulkActivationTaskSnapshot[]): BulkActivationPlan {
  const items = tasks.map((task): BulkActivationPlanItem => {
    if (isManualTask(task.taskCode)) {
      return {
        task,
        policy: {
          cadence: task.cadence as FrequencyPolicyResult["cadence"],
          scheduleDetail: task.scheduleDetail,
          defaulted: false,
          note: "MANUAL- task excluded",
        },
        skipReason: "MANUAL_TASK",
        phoneWarning: !toWhatsAppNumber(task.employeePhone),
      };
    }
    if (!task.employeeActive) {
      return {
        task,
        policy: {
          cadence: task.cadence as FrequencyPolicyResult["cadence"],
          scheduleDetail: task.scheduleDetail,
          defaulted: false,
          note: "employee inactive",
        },
        skipReason: "EMPLOYEE_INACTIVE",
        phoneWarning: !toWhatsAppNumber(task.employeePhone),
      };
    }
    const policy = applyFrequencyPolicy({
      employeeName: task.employeeName,
      description: task.taskDescription,
      statedCadence: task.cadence,
      statedScheduleDetail: task.scheduleDetail,
    });
    return {
      task,
      policy,
      skipReason: policy.cadence === "NEEDS_DATE" ? "NEEDS_DATE" : null,
      phoneWarning: !toWhatsAppNumber(task.employeePhone),
    };
  });
  return {
    items,
    activatable: items.filter((item) => item.skipReason === null),
    skipped: items.filter((item) => item.skipReason !== null),
  };
}

export async function loadBulkActivationPlan(
  database: Pick<PrismaClient, "taskMaster">,
  taskCodes?: readonly string[],
): Promise<BulkActivationPlan> {
  const rows = await database.taskMaster.findMany({
    where: {
      active: false,
      ...(taskCodes ? { taskCode: { in: [...taskCodes] } } : {}),
    },
    select: {
      id: true,
      taskCode: true,
      taskDescription: true,
      cadence: true,
      scheduleDetail: true,
      active: true,
      scheduleEffectiveFrom: true,
      startDate: true,
      endDate: true,
      updatedAt: true,
      employeeId: true,
      employee: {
        select: {
          name: true,
          active: true,
          phone: true,
        },
      },
    },
    orderBy: [{ employee: { name: "asc" } }, { taskCode: "asc" }],
  });
  return buildBulkActivationPlan(rows.map((row) => ({
    id: row.id,
    taskCode: row.taskCode,
    taskDescription: row.taskDescription,
    cadence: row.cadence,
    scheduleDetail: row.scheduleDetail,
    active: row.active,
    scheduleEffectiveFrom: row.scheduleEffectiveFrom,
    startDate: row.startDate,
    endDate: row.endDate,
    updatedAt: row.updatedAt,
    employeeId: row.employeeId,
    employeeName: row.employee.name,
    employeeActive: row.employee.active,
    employeePhone: row.employee.phone,
  })));
}

function activationReason(item: BulkActivationPlanItem): string {
  if (!item.policy.defaulted) return "Activate all inactive tasks";
  const detail = item.policy.scheduleDetail ?? "no-detail";
  return `Activate all inactive tasks | default frequency applied: ${item.policy.cadence}/${detail}`;
}

export async function commitBulkActivationInTransaction(
  transaction: ActivationTransaction,
  plan: BulkActivationPlan,
  actorUserId: string,
  effectiveFromKey: string,
  activationRunId: string,
  runStartedAt: Date,
): Promise<number> {
  const activatable = plan.activatable;
  if (!activatable.length) return 0;

  for (const item of activatable) {
    const task = item.task;
    const updated = await transaction.taskMaster.updateMany({
      where: {
        id: task.id,
        taskCode: task.taskCode,
        employeeId: task.employeeId,
        active: false,
        cadence: task.cadence,
        scheduleDetail: task.scheduleDetail,
        updatedAt: task.updatedAt,
      },
      data: {
        cadence: item.policy.cadence === "NEEDS_DATE" ? task.cadence : item.policy.cadence,
        scheduleDetail: item.policy.scheduleDetail,
        ...taskActiveUpdateData(false, true, effectiveFromKey),
      },
    });
    if (updated.count !== 1) {
      throw new Error(`Task "${task.taskCode}" changed during bulk activation.`);
    }
  }

  const audits = await transaction.taskMasterChange.createMany({
    data: activatable.map((item) => {
      const task = item.task;
      return {
        taskMasterId: task.id,
        actorUserId,
        changes: {
          active: { from: false, to: true },
          cadence: { from: task.cadence, to: item.policy.cadence },
          scheduleDetail: { from: task.scheduleDetail, to: item.policy.scheduleDetail },
          scheduleEffectiveFrom: { from: task.scheduleEffectiveFrom?.toISOString() ?? null, to: effectiveFromKey },
          activationRunId,
          runStartedAt: runStartedAt.toISOString(),
          beforeCadence: task.cadence,
          beforeScheduleDetail: task.scheduleDetail,
          afterCadence: item.policy.cadence,
          afterScheduleDetail: item.policy.scheduleDetail,
        } as Prisma.InputJsonObject,
        reason: activationReason(item),
      };
    }),
  });
  if (audits.count !== activatable.length) {
    throw new Error(`Wrote ${audits.count} of ${activatable.length} bulk activation audits.`);
  }
  return audits.count;
}

export async function commitBulkActivation(
  database: ActivationDatabase,
  plan: BulkActivationPlan,
  actorUserId: string,
  effectiveFromKey: string,
  activationRunId: string,
  runStartedAt: Date,
): Promise<number> {
  return database.$transaction(
    (transaction) => commitBulkActivationInTransaction(
      transaction,
      plan,
      actorUserId,
      effectiveFromKey,
      activationRunId,
      runStartedAt,
    ),
    { isolationLevel: "Serializable", maxWait: 20_000, timeout: 120_000 },
  );
}

type AuditRow = {
  taskMasterId: string;
  actorUserId: string;
  changes: Prisma.JsonValue;
  reason: string | null;
};

function activationAuditRows(rows: AuditRow[], runId: string): AuditRow[] {
  return rows.filter((row) => {
    if (!row.reason?.startsWith("Activate all inactive tasks")) return false;
    const changes = row.changes as { activationRunId?: string };
    return changes.activationRunId === runId;
  });
}

export async function verifyBulkActivation(
  database: Pick<PrismaClient, "taskMaster" | "taskMasterChange">,
  actorUserId: string,
  activationRunId: string,
): Promise<{ taskCount: number; auditCount: number; employeeIds: string[] }> {
  const auditRows = await database.taskMasterChange.findMany({
    where: {
      actorUserId,
      reason: { startsWith: "Activate all inactive tasks" },
    },
    select: {
      taskMasterId: true,
      actorUserId: true,
      changes: true,
      reason: true,
    },
  });
  const rows = activationAuditRows(auditRows, activationRunId);
  if (!rows.length) throw new Error(`No activation audit rows found for run "${activationRunId}".`);
  const tasks = await database.taskMaster.findMany({
    where: { id: { in: rows.map(({ taskMasterId }) => taskMasterId) } },
    select: {
      id: true,
      active: true,
      cadence: true,
      scheduleDetail: true,
      scheduleEffectiveFrom: true,
      employeeId: true,
    },
  });
  if (tasks.length !== rows.length) throw new Error("One or more activation audit tasks are missing.");
  for (const audit of rows) {
    const task = tasks.find((candidate) => candidate.id === audit.taskMasterId);
    const changes = audit.changes as {
      afterCadence?: string;
      afterScheduleDetail?: string | null;
      scheduleEffectiveFrom?: { to?: string };
    };
    if (!task ||
      !task.active ||
      task.cadence !== changes.afterCadence ||
      task.scheduleDetail !== changes.afterScheduleDetail ||
      !task.scheduleEffectiveFrom ||
      !changes.scheduleEffectiveFrom?.to ||
      dateKey(task.scheduleEffectiveFrom) !== changes.scheduleEffectiveFrom.to) {
      throw new Error(`Activation verification failed for task "${audit.taskMasterId}".`);
    }
  }
  return {
    taskCount: tasks.length,
    auditCount: rows.length,
    employeeIds: [...new Set(tasks.map(({ employeeId }) => employeeId))],
  };
}

type RollbackAudit = AuditRow & {
  changes: Prisma.JsonValue;
};

export async function loadBulkRollbackPlan(
  database: Pick<PrismaClient, "taskMaster" | "taskMasterChange" | "dailyChecklistItem" | "assignmentQueueItem">,
  actorUserId: string,
  activationRunId: string,
  todayKey: string,
) {
  const auditRows = await database.taskMasterChange.findMany({
    where: {
      actorUserId,
      reason: { startsWith: "Activate all inactive tasks" },
    },
    select: {
      taskMasterId: true,
      actorUserId: true,
      changes: true,
      reason: true,
    },
  });
  const rows = activationAuditRows(auditRows, activationRunId) as RollbackAudit[];
  if (!rows.length) throw new Error(`No activation audit rows found for run "${activationRunId}".`);
  const runStartedAt = (rows[0].changes as { runStartedAt?: string }).runStartedAt;
  if (!runStartedAt) throw new Error("Activation run start timestamp is missing.");
  const taskIds = rows.map(({ taskMasterId }) => taskMasterId);
  const [tasks, checklists, queueItems] = await Promise.all([
    database.taskMaster.findMany({
      where: { id: { in: taskIds } },
      select: {
        id: true,
        taskCode: true,
        employeeId: true,
        active: true,
        cadence: true,
        scheduleDetail: true,
        updatedAt: true,
      },
    }),
    database.dailyChecklistItem.findMany({
      where: {
        taskMasterId: { in: taskIds },
        date: { gte: dbDate(todayKey) },
        createdAt: { gte: new Date(runStartedAt) },
      },
      select: {
        id: true,
        taskMasterId: true,
        date: true,
        updatedAt: true,
        checklistCode: true,
        status: true,
        seniorRemarks: true,
        employeeResponse: true,
        employeeRespondedAt: true,
        formSubmissionTimestamp: true,
        reminderCount: true,
        lastRemindedAt: true,
        escalated: true,
        escalatedAt: true,
        escalationTier: true,
        colorStatus: true,
        deliveryStatus: true,
        needsManualReconciliation: true,
        notifications: { select: { id: true } },
        activity: { select: { id: true } },
        escalationLogs: { select: { id: true } },
      },
    }),
    database.assignmentQueueItem.findMany({
      where: {
        taskMasterId: { in: taskIds },
        date: { gte: dbDate(todayKey) },
        createdAt: { gte: new Date(runStartedAt) },
      },
      select: { id: true, queueCode: true, taskMasterId: true, date: true },
    }),
  ]);
  const removal = rollbackRowsToRemove(
    checklists as RollbackChecklistSnapshot[],
    queueItems as RollbackQueueSnapshot[],
  );
  return { rows, tasks, checklists: removal.checklists, queueItems: removal.queueItems };
}

export async function rollbackBulkActivation(
  database: ActivationDatabase,
  actorUserId: string,
  activationRunId: string,
  todayKey: string,
): Promise<{ changed: number; removedChecklists: number; removedQueueItems: number }> {
  return database.$transaction(async (transaction) => {
    const plan = await loadBulkRollbackPlan(
      transaction,
      actorUserId,
      activationRunId,
      todayKey,
    );
    for (const task of plan.tasks) {
      const audit = plan.rows.find((row) => row.taskMasterId === task.id);
      const changes = audit?.changes as {
        beforeCadence?: Cadence;
        beforeScheduleDetail?: string | null;
        afterCadence?: Cadence;
        afterScheduleDetail?: string | null;
      };
      if (!audit || !changes.beforeCadence || !changes.afterCadence) {
        throw new Error(`Rollback audit data is missing for task "${task.id}".`);
      }
      const updated = await transaction.taskMaster.updateMany({
        where: {
          id: task.id,
          active: true,
          cadence: changes.afterCadence,
          scheduleDetail: changes.afterScheduleDetail,
          updatedAt: task.updatedAt,
        },
        data: {
          cadence: changes.beforeCadence,
          scheduleDetail: changes.beforeScheduleDetail,
          ...taskActiveUpdateData(true, false, todayKey),
        },
      });
      if (updated.count !== 1) throw new Error(`Task "${task.taskCode}" changed during rollback.`);
    }

    const audits = await transaction.taskMasterChange.createMany({
      data: plan.rows.map((row) => ({
        taskMasterId: row.taskMasterId,
        actorUserId,
        changes: {
          activationRunId,
          rollback: true,
        } as Prisma.InputJsonObject,
        reason: "Rollback Activate all inactive tasks",
      })),
    });
    if (audits.count !== plan.rows.length) throw new Error("Rollback audit count mismatch.");

    for (const item of plan.checklists) {
      const deleted = await transaction.dailyChecklistItem.deleteMany({
        where: { id: item.id, date: { gte: dbDate(todayKey) }, status: "PENDING", updatedAt: item.updatedAt },
      });
      if (deleted.count !== 1) throw new Error(`Checklist row "${item.checklistCode}" changed during rollback.`);
    }
    const queueDelete = plan.queueItems.length
      ? await transaction.assignmentQueueItem.deleteMany({
          where: { id: { in: plan.queueItems.map((item) => item.id) }, date: { gte: dbDate(todayKey) } },
        })
      : { count: 0 };
    if (queueDelete.count !== plan.queueItems.length) throw new Error("Queue rows changed during rollback.");
    return {
      changed: plan.tasks.length,
      removedChecklists: plan.checklists.length,
      removedQueueItems: queueDelete.count,
    };
  }, { isolationLevel: "Serializable", maxWait: 20_000, timeout: 120_000 });
}
