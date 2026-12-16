import type { Prisma } from "@prisma/client";

import { checklistCodeSuffix } from "@/lib/cadence";

export type TaskCodeTransaction = Pick<Prisma.TransactionClient, "$executeRaw" | "$queryRaw" | "taskCodeSequence">;

const TASK_CODE_SEQUENCE_ID = 1;
const MAX_TASK_CODE_ATTEMPTS = 1000;

export async function isChecklistCodeSuffixAvailable(
  tx: TaskCodeTransaction,
  taskCode: string,
  excludeTaskCode?: string,
): Promise<boolean> {
  const suffix = checklistCodeSuffix(taskCode);

  const lockKey = "task-code-suffix";
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
  const collisions = await tx.$queryRaw<Array<{ taskCode: string }>>`
    SELECT "taskCode"
    FROM "TaskMaster"
    WHERE COALESCE(NULLIF(RIGHT(REGEXP_REPLACE("taskCode", '[^A-Za-z0-9]', '', 'g'), 8), ''), '00000000') = ${suffix}
      AND "taskCode" <> ${excludeTaskCode ?? ""}
    LIMIT 1
  `;

  return collisions.length === 0;
}

export async function reserveGeneratedTaskCode(tx: TaskCodeTransaction): Promise<string> {
  for (let attempt = 0; attempt < MAX_TASK_CODE_ATTEMPTS; attempt += 1) {
    const sequence = await tx.taskCodeSequence.upsert({
      where: { id: TASK_CODE_SEQUENCE_ID },
      update: { nextValue: { increment: 1 } },
      create: { id: TASK_CODE_SEQUENCE_ID, nextValue: 1 },
    });
    const taskCode = `TSK-${String(sequence.nextValue).padStart(6, "0")}`;
    if (await isChecklistCodeSuffixAvailable(tx, taskCode)) return taskCode;
  }

  throw new Error("Unable to allocate a unique task code after 1000 attempts.");
}
