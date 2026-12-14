import type { Prisma, PrismaClient } from "@prisma/client";

import type { Cadence } from "@/lib/cadence";
import { dateKey } from "@/lib/dates";
import { taskActiveUpdateData } from "@/lib/task-activation";

export type SowActivationBatch4Task = {
  employeeName: string;
  employeeId: string;
  taskCode: string;
  cadence: Cadence;
  scheduleDetail: string | null;
  firstDueDate: string;
  jobDescriptionLine: number;
};

const TODO_CONFIRM = "TODO_CONFIRM";

export const SOW_ACTIVATION_BATCH_4: readonly SowActivationBatch4Task[] = [
  { employeeName: "Sonu Nishad", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 1 },
  { employeeName: "Sonu Nishad", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 3 },
  { employeeName: "Sonu Nishad", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 4 },
  { employeeName: "Sonu Nishad", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 5 },
  { employeeName: "Sonu Nishad", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 7 },
  { employeeName: "Om Kumar Choudhury", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 1 },
  { employeeName: "Om Kumar Choudhury", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 2 },
  { employeeName: "Om Kumar Choudhury", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 3 },
  { employeeName: "Om Kumar Choudhury", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 4 },
  { employeeName: "Om Kumar Choudhury", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 5 },
  { employeeName: "Om Kumar Choudhury", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 6 },
  { employeeName: "Om Kumar Choudhury", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 7 },
  { employeeName: "Om Kumar Choudhury", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 8 },
  { employeeName: "Deb Kumar Nag", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 1 },
  { employeeName: "Deb Kumar Nag", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 2 },
  { employeeName: "Deb Kumar Nag", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 3 },
  { employeeName: "Deb Kumar Nag", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 4 },
  { employeeName: "Deb Kumar Nag", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 6 },
  { employeeName: "Deb Kumar Nag", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 8 },
  { employeeName: "Deb Kumar Nag", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 9 },
  { employeeName: "Deb Kumar Nag", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 10 },
  { employeeName: "Deb Kumar Nag", employeeId: TODO_CONFIRM, taskCode: TODO_CONFIRM, cadence: "DAILY", scheduleDetail: null, firstDueDate: TODO_CONFIRM, jobDescriptionLine: 12 },
] as const;

export const SOW_ACTIVATION_BATCH_4_TASK_CODES = SOW_ACTIVATION_BATCH_4.map(
  ({ taskCode }) => taskCode,
);

export const SOW_ACTIVATION_BATCH_4_HELD_LINES = [
  { employeeName: "Sonu Nishad", jobDescriptionLine: 2, reason: "weekday UNKNOWN" },
  { employeeName: "Sonu Nishad", jobDescriptionLine: 8, reason: "no frequency" },
] as const;

export const SOW_ACTIVATION_BATCH_4_EXCLUDED_LINES = [
  { employeeName: "Sonu Nishad", jobDescriptionLine: 6, reason: "AS PER REQ" },
  { employeeName: "Deb Kumar Nag", jobDescriptionLine: 5, reason: "AS PER REQ" },
  { employeeName: "Deb Kumar Nag", jobDescriptionLine: 7, reason: "ALREADY ACTIVE" },
  { employeeName: "Deb Kumar Nag", jobDescriptionLine: 11, reason: "ALREADY ACTIVE" },
] as const;

function validateSowActivationBatch4Subset(tasks: readonly SowActivationBatch4Task[]): void {
  if (tasks.length === 0) throw new Error("Batch 4 requires at least one activation task.");
  for (const task of tasks) {
    if ([task.employeeId, task.taskCode, task.firstDueDate].includes(TODO_CONFIRM)) {
      throw new Error(`Batch 4 has TODO_CONFIRM values for "${task.employeeName}" line ${task.jobDescriptionLine}.`);
    }
    if (task.cadence !== "DAILY") {
      throw new Error(`Batch 4 task "${task.taskCode}" must be DAILY.`);
    }
    const held = SOW_ACTIVATION_BATCH_4_HELD_LINES.some(
      (line) => line.employeeName === task.employeeName && line.jobDescriptionLine === task.jobDescriptionLine,
    );
    const excluded = SOW_ACTIVATION_BATCH_4_EXCLUDED_LINES.some(
      (line) => line.employeeName === task.employeeName && line.jobDescriptionLine === task.jobDescriptionLine,
    );
    if (held || excluded) {
      throw new Error(`Batch 4 task "${task.taskCode}" is held or excluded.`);
    }
  }
  if (new Set(tasks.map(({ taskCode }) => taskCode)).size !== tasks.length) {
    throw new Error("Batch 4 task codes must be unique.");
  }
}

export function validateSowActivationBatch4(tasks: readonly SowActivationBatch4Task[]): void {
  validateSowActivationBatch4Subset(tasks);
  if (tasks.length !== 22) throw new Error("Batch 4 must contain exactly 22 activation tasks.");
}

export type SowActivationBatch4Snapshot = SowActivationBatch4Task & {
  id: string;
  active: boolean;
  scheduleEffectiveFrom: Date | null;
  updatedAt: Date;
};

type ActivationDatabase = Pick<PrismaClient, "$transaction" | "taskMaster" | "taskMasterChange">;
type ActivationTransaction = Pick<Prisma.TransactionClient, "taskMaster" | "taskMasterChange">;

export async function activateSowBatch4TasksInTransaction(
  transaction: ActivationTransaction,
  tasks: readonly SowActivationBatch4Snapshot[],
  actorUserId: string,
  effectiveFromKey: string,
): Promise<number> {
  validateSowActivationBatch4Subset(tasks);
  const allInactive = tasks.every((task) => !task.active && task.scheduleDetail === null);
  const allCommitted = tasks.every((task) =>
    task.active &&
    task.scheduleDetail === null &&
    task.scheduleEffectiveFrom !== null &&
    dateKey(task.scheduleEffectiveFrom) === effectiveFromKey,
  );
  if (allCommitted) return 0;
  if (!allInactive) throw new Error("Batch 4 tasks are in a partial or mismatched activation state.");

  for (const task of tasks) {
    const updated = await transaction.taskMaster.updateMany({
      where: {
        id: task.id,
        taskCode: task.taskCode,
        employeeId: task.employeeId,
        active: false,
        scheduleDetail: null,
        updatedAt: task.updatedAt,
      },
      data: taskActiveUpdateData(false, true, effectiveFromKey),
    });
    if (updated.count !== 1) {
      throw new Error(`Task "${task.taskCode}" changed during batch-4 activation.`);
    }
  }

  const audits = await transaction.taskMasterChange.createMany({
    data: tasks.map((task) => ({
      taskMasterId: task.id,
      actorUserId,
      changes: {
        active: { from: false, to: true },
        scheduleEffectiveFrom: { from: null, to: effectiveFromKey },
      } as Prisma.InputJsonObject,
      reason: "SOW batch 4",
    })),
  });
  if (audits.count !== tasks.length) {
    throw new Error(`Wrote ${audits.count} of ${tasks.length} batch-4 audits.`);
  }
  return audits.count;
}

export async function activateSowBatch4Tasks(
  database: ActivationDatabase,
  tasks: readonly SowActivationBatch4Snapshot[],
  actorUserId: string,
  effectiveFromKey: string,
  dryRun: boolean,
): Promise<number> {
  validateSowActivationBatch4Subset(tasks);
  if (dryRun) return 0;

  const allInactive = tasks.every((task) => !task.active && task.scheduleDetail === null);
  const allCommitted = tasks.every((task) =>
    task.active &&
    task.scheduleDetail === null &&
    task.scheduleEffectiveFrom !== null &&
    dateKey(task.scheduleEffectiveFrom) === effectiveFromKey,
  );
  if (allCommitted) return 0;
  if (!allInactive) throw new Error("Batch 4 tasks are in a partial or mismatched activation state.");

  return database.$transaction(
    (transaction) => activateSowBatch4TasksInTransaction(transaction, tasks, actorUserId, effectiveFromKey),
    { isolationLevel: "Serializable", maxWait: 20_000, timeout: 120_000 },
  );
}
