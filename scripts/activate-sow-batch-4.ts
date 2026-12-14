#!/usr/bin/env tsx

import { DateTime } from "luxon";
import type { Prisma, PrismaClient } from "@prisma/client";

import { toWhatsAppNumber } from "@/lib/business-logic";
import { addDays, dbDate, dateKey, istDateKey } from "@/lib/dates";
import {
  rollbackRowsToRemove,
  type RollbackChecklistSnapshot,
  type RollbackQueueSnapshot,
} from "@/lib/sow-activation-batch";
import {
  activateSowBatch4TasksInTransaction,
  SOW_ACTIVATION_BATCH_4,
  SOW_ACTIVATION_BATCH_4_TASK_CODES,
  validateSowActivationBatch4,
  type SowActivationBatch4Snapshot,
} from "@/lib/sow-activation-batch-4";
import { updateEmployee } from "@/lib/services/employee-service";
import { nextDueDates } from "@/lib/task-schedule";
import { taskActiveUpdateData } from "@/lib/task-activation";

const EXPECTED_DATABASE_HOST = "aws-0-ap-northeast-1.pooler.supabase.com";
const EXPECTED_DATABASE_NAME = "postgres";
const ACTIVATION_REASON = "SOW batch 4";
const ROLLBACK_REASON = "SOW batch 4 rollback";

type ScriptTask = SowActivationBatch4Snapshot & {
  employeeActive: boolean;
  employeePhone: string | null;
  startDate: Date | null;
  endDate: Date | null;
};

type Scope = { tasks: ScriptTask[] };

type SetPhone = { name: string; phone: string };

type Options = {
  commit: boolean;
  rollback: boolean;
  verify: boolean;
  allowEarly: boolean;
  actorUserId: string | null;
  setPhone: SetPhone | null;
};

type EmployeePrecondition = {
  employeeId: string;
  employeeName: string;
  tasks: ScriptTask[];
  ready: boolean;
  reason: string;
  dueTaskCount: number;
};

function directUrlFromEnvironment(): string {
  const configured = process.env.DIRECT_URL;
  if (!configured?.trim()) {
    throw new Error("DIRECT_URL is required in the environment; this script never reads .env.");
  }
  return configured.trim().replace(/^(['"])(.*)\1$/, "$2");
}

function printTarget(directUrl: string): void {
  let target: URL;
  try {
    target = new URL(directUrl);
  } catch {
    throw new Error("DIRECT_URL is invalid; refusing to connect.");
  }
  const host = target.hostname;
  const database = target.pathname.replace(/^\//, "");
  const port = target.port || "5432";
  console.log(`Target production database: host=${host} database=${database} port=${port}`);
  if (host !== EXPECTED_DATABASE_HOST || database !== EXPECTED_DATABASE_NAME || port !== "5432") {
    throw new Error("Unexpected production database target; refusing to continue.");
  }
}

function parseOptions(args: string[]): Options {
  const allowed = new Set(["--commit", "--rollback", "--verify", "--allow-early"]);
  const invalid = args.filter((arg) =>
    !allowed.has(arg) &&
    !arg.startsWith("--actor-user-id=") &&
    !arg.startsWith("--set-phone="),
  );
  if (invalid.length) {
    throw new Error("Usage: tsx scripts/activate-sow-batch-4.ts [--rollback] [--verify --actor-user-id=<id>] [--commit --actor-user-id=<id> --allow-early] [--set-phone=\"Full Name=+91...\"]");
  }
  const actorArgs = args.filter((arg) => arg.startsWith("--actor-user-id="));
  const actorUserId = actorArgs[0]?.slice("--actor-user-id=".length) ?? null;
  if (actorArgs.length > 1 || actorUserId === "") {
    throw new Error("Provide at most one non-empty --actor-user-id=<id>.");
  }
  const setPhoneArgs = args.filter((arg) => arg.startsWith("--set-phone="));
  if (setPhoneArgs.length > 1) throw new Error("Provide at most one --set-phone.");
  let setPhone: SetPhone | null = null;
  if (setPhoneArgs.length) {
    const value = setPhoneArgs[0].slice("--set-phone=".length);
    const separator = value.indexOf("=");
    if (separator <= 0 || separator === value.length - 1) {
      throw new Error('--set-phone requires "Full Name=+91XXXXXXXXXX".');
    }
    setPhone = { name: value.slice(0, separator).trim(), phone: value.slice(separator + 1).trim() };
  }
  if (args.includes("--rollback") && setPhone) {
    throw new Error("--set-phone is only supported for activation.");
  }
  const verify = args.includes("--verify");
  if (verify && (args.includes("--commit") || args.includes("--rollback") || setPhone)) {
    throw new Error("--verify cannot be combined with --commit, --rollback, or --set-phone.");
  }
  return {
    commit: args.includes("--commit"),
    rollback: args.includes("--rollback"),
    verify,
    allowEarly: args.includes("--allow-early"),
    actorUserId,
    setPhone,
  };
}

function currentIstTime(now = new Date()): DateTime {
  return DateTime.fromJSDate(now, { zone: "UTC" }).setZone("Asia/Kolkata");
}

function assertCommitTime(options: Options, now = new Date()): void {
  const ist = currentIstTime(now);
  if (options.commit && ist.hour < 20 && !options.allowEarly) {
    throw new Error(`Production commit is blocked before 20:00 IST (current time ${ist.toFormat("yyyy-LL-dd HH:mm:ss")} IST); pass --allow-early only with explicit approval.`);
  }
}

function assertScheduleAllowlist(): void {
  validateSowActivationBatch4(SOW_ACTIVATION_BATCH_4);
  if (SOW_ACTIVATION_BATCH_4_TASK_CODES.length !== 22 ||
    new Set(SOW_ACTIVATION_BATCH_4_TASK_CODES).size !== 22) {
    throw new Error("The batch-4 taskCode allowlist must contain exactly 22 unique tasks.");
  }
}

function firstDueDate(task: typeof SOW_ACTIVATION_BATCH_4[number], tomorrowKey: string): string {
  const result = nextDueDates(
    { cadence: task.cadence, scheduleDetail: task.scheduleDetail },
    tomorrowKey,
    1,
  )[0];
  if (!result) throw new Error(`Task "${task.taskCode}" has no due occurrence on or after ${tomorrowKey}.`);
  if (result !== task.firstDueDate) {
    throw new Error(`Task "${task.taskCode}" first due date is ${result}, expected ${task.firstDueDate}.`);
  }
  return result;
}

function validateScope(tasks: ScriptTask[], tomorrowKey: string): Scope {
  const byCode = new Map(tasks.map((task) => [task.taskCode, task]));
  if (tasks.length !== 22 || byCode.size !== 22) {
    throw new Error(`Expected exactly 22 unique approved tasks; found ${tasks.length}.`);
  }
  const ordered = SOW_ACTIVATION_BATCH_4.map((expected) => {
    const task = byCode.get(expected.taskCode);
    if (!task) throw new Error(`Approved task "${expected.taskCode}" is missing.`);
    if (task.employeeId !== expected.employeeId ||
      task.employeeName !== expected.employeeName ||
      task.cadence !== expected.cadence ||
      task.scheduleDetail !== expected.scheduleDetail) {
      throw new Error(`Task "${expected.taskCode}" differs from the approved batch-4 scope.`);
    }
    const actualFirstDue = nextDueDates({
      cadence: task.cadence,
      scheduleDetail: task.scheduleDetail,
      startDate: task.startDate ? dateKey(task.startDate) : null,
      endDate: task.endDate ? dateKey(task.endDate) : null,
    }, tomorrowKey, 1)[0];
    if (actualFirstDue !== firstDueDate(expected, tomorrowKey)) {
      throw new Error(`Task "${expected.taskCode}" does not have the approved first due date.`);
    }
    return task;
  });
  return { tasks: ordered };
}

async function loadScope(
  database: Pick<PrismaClient, "taskMaster"> | Prisma.TransactionClient,
  tomorrowKey: string,
): Promise<Scope> {
  const rows = await database.taskMaster.findMany({
    where: { taskCode: { in: [...SOW_ACTIVATION_BATCH_4_TASK_CODES] } },
    select: {
      id: true,
      taskCode: true,
      employeeId: true,
      active: true,
      cadence: true,
      scheduleDetail: true,
      scheduleEffectiveFrom: true,
      startDate: true,
      endDate: true,
      updatedAt: true,
      employee: {
        select: {
          id: true,
          name: true,
          active: true,
          phone: true,
        },
      },
    },
  });
  const tasks: ScriptTask[] = rows.map((row) => ({
    id: row.id,
    taskCode: row.taskCode,
    employeeId: row.employeeId,
    employeeName: row.employee.name,
    employeeActive: row.employee.active,
    employeePhone: row.employee.phone,
    active: row.active,
    cadence: row.cadence,
    scheduleDetail: row.scheduleDetail,
    scheduleEffectiveFrom: row.scheduleEffectiveFrom,
    startDate: row.startDate,
    endDate: row.endDate,
    updatedAt: row.updatedAt,
    firstDueDate: SOW_ACTIVATION_BATCH_4.find((task) => task.taskCode === row.taskCode)!.firstDueDate,
    jobDescriptionLine: SOW_ACTIVATION_BATCH_4.find((task) => task.taskCode === row.taskCode)!.jobDescriptionLine,
  }));
  return validateScope(tasks, tomorrowKey);
}

function employeePreconditions(
  scope: Scope,
  tomorrowKey: string,
  setPhone: SetPhone | null,
): EmployeePrecondition[] {
  const byEmployee = new Map<string, ScriptTask[]>();
  for (const task of scope.tasks) {
    const tasks = byEmployee.get(task.employeeId) ?? [];
    tasks.push(task);
    byEmployee.set(task.employeeId, tasks);
  }
  return [...byEmployee.entries()].map(([employeeId, tasks]) => {
    const employeeName = tasks[0].employeeName;
    const plannedPhone = setPhone?.name === employeeName ? setPhone.phone : tasks[0].employeePhone;
    const dueTaskCount = tasks.filter((task) =>
      nextDueDates({
        cadence: task.cadence,
        scheduleDetail: task.scheduleDetail,
        startDate: task.startDate ? dateKey(task.startDate) : null,
        endDate: task.endDate ? dateKey(task.endDate) : null,
      }, tomorrowKey, 1)[0] === tomorrowKey,
    ).length;
    let reason = "READY";
    if (!tasks[0].employeeActive) reason = "EMPLOYEE_INACTIVE";
    else if (!toWhatsAppNumber(plannedPhone)) reason = "PHONE_MISSING";
    else if (dueTaskCount === 0) reason = "NO_DUE_TASK";
    else if (!tasks.every((task) => !task.active) &&
      !tasks.every((task) =>
        task.active &&
        task.scheduleEffectiveFrom !== null &&
        dateKey(task.scheduleEffectiveFrom) === tomorrowKey,
      )) {
      reason = "PARTIAL_OR_MISMATCHED_TASK_STATE";
    }
    return {
      employeeId,
      employeeName,
      tasks,
      ready: reason === "READY",
      reason,
      dueTaskCount,
    };
  });
}

function printPlan(scope: Scope, tomorrowKey: string, setPhone: SetPhone | null): EmployeePrecondition[] {
  const preconditions = employeePreconditions(scope, tomorrowKey, setPhone);
  for (const employee of preconditions) {
    console.log(
      `${employee.ready ? "READY" : "BLOCKED"} | ${employee.employeeName} | ${employee.employeeId} | dueTomorrow=${employee.dueTaskCount} | ${employee.reason}`,
    );
    if (setPhone?.name === employee.employeeName) {
      console.log(`SET-PHONE PLAN | ${employee.employeeName} | ${setPhone.phone}`);
    }
  }
  return preconditions;
}

async function assertActorExists(prisma: PrismaClient, actorUserId: string | null): Promise<string> {
  if (!actorUserId) throw new Error("Production writes require --actor-user-id=<id>.");
  const actor = await prisma.user.findUnique({ where: { id: actorUserId }, select: { id: true } });
  if (!actor) throw new Error("The requested audit actor does not exist.");
  return actor.id;
}

async function applySetPhone(
  prisma: PrismaClient,
  scope: Scope,
  actorUserId: string,
  setPhone: SetPhone,
): Promise<void> {
  const employee = scope.tasks.find((task) => task.employeeName === setPhone.name);
  if (!employee) throw new Error(`--set-phone name "${setPhone.name}" is not in batch 4.`);
  if (!toWhatsAppNumber(setPhone.phone)) throw new Error(`--set-phone phone for "${setPhone.name}" is invalid.`);
  await updateEmployee(prisma, employee.employeeId, actorUserId, { phone: setPhone.phone }, "SOW batch 4 phone update");
}

async function commitActivation(
  prisma: PrismaClient,
  actorUserId: string,
  todayKey: string,
  tomorrowKey: string,
): Promise<number> {
  return prisma.$transaction(async (transaction) => {
    if (istDateKey() !== todayKey) throw new Error("IST business date changed during activation.");
    const scope = await loadScope(transaction, tomorrowKey);
    const preconditions = employeePreconditions(scope, tomorrowKey, null);
    let changed = 0;
    for (const employee of preconditions) {
      if (!employee.ready) {
        console.log(`SKIP BLOCKED EMPLOYEE | ${employee.employeeName} | ${employee.reason}`);
        continue;
      }
      changed += await activateSowBatch4TasksInTransaction(
        transaction,
        employee.tasks,
        actorUserId,
        tomorrowKey,
      );
    }
    return changed;
  }, { isolationLevel: "Serializable", maxWait: 20_000, timeout: 120_000 });
}

async function verifyCommit(
  prisma: PrismaClient,
  actorUserId: string,
  effectiveFromKey: string,
): Promise<void> {
  const scope = await loadScope(prisma, effectiveFromKey);
  for (const task of scope.tasks) {
    if (!task.active || task.scheduleEffectiveFrom === null ||
      dateKey(task.scheduleEffectiveFrom) !== effectiveFromKey) {
      throw new Error(`Post-commit verification failed for "${task.taskCode}".`);
    }
    console.log(`VERIFY TASK | ${task.taskCode} | active=true | scheduleEffectiveFrom=${effectiveFromKey}`);
  }
  const auditCount = await prisma.taskMasterChange.count({
    where: {
      taskMasterId: { in: scope.tasks.map(({ id }) => id) },
      actorUserId,
      reason: ACTIVATION_REASON,
    },
  });
  console.log(`VERIFY AUDITS | reason="${ACTIVATION_REASON}" actor=${actorUserId} rows=${auditCount}/22`);
  if (auditCount !== 22) throw new Error(`Post-commit audit count was ${auditCount}, expected 22.`);
}

async function loadRollbackRows(
  database: PrismaClient | Prisma.TransactionClient,
  taskIds: string[],
  today: Date,
) {
  const [checklists, queueItems] = await Promise.all([
    database.dailyChecklistItem.findMany({
      where: { taskMasterId: { in: taskIds }, date: { gte: today } },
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
      where: { taskMasterId: { in: taskIds }, date: { gte: today } },
      select: { id: true, queueCode: true, taskMasterId: true, date: true },
    }),
  ]);
  return {
    checklists: checklists as RollbackChecklistSnapshot[],
    queueItems: queueItems as RollbackQueueSnapshot[],
  };
}

async function commitRollback(
  prisma: PrismaClient,
  actorUserId: string,
  todayKey: string,
  tomorrowKey: string,
): Promise<{ changed: number; removedChecklists: number; removedQueueItems: number }> {
  return prisma.$transaction(async (transaction) => {
    if (istDateKey() !== todayKey) throw new Error("IST business date changed during rollback.");
    const scope = await loadScope(transaction, tomorrowKey);
    const taskIds = scope.tasks.map(({ id }) => id);
    const rows = await loadRollbackRows(transaction, taskIds, dbDate(todayKey));
    const removalPlan = rollbackRowsToRemove(rows.checklists, rows.queueItems);
    for (const task of scope.tasks) {
      const updated = await transaction.taskMaster.updateMany({
        where: {
          id: task.id,
          taskCode: task.taskCode,
          employeeId: task.employeeId,
          active: true,
          scheduleDetail: null,
          updatedAt: task.updatedAt,
        },
        data: {
          ...taskActiveUpdateData(true, false, todayKey),
          scheduleDetail: null,
        },
      });
      if (updated.count !== 1) throw new Error(`Task "${task.taskCode}" changed during rollback.`);
    }
    const audits = await transaction.taskMasterChange.createMany({
      data: scope.tasks.map((task) => ({
        taskMasterId: task.id,
        actorUserId,
        changes: { active: { from: true, to: false } } as Prisma.InputJsonObject,
        reason: ROLLBACK_REASON,
      })),
    });
    if (audits.count !== scope.tasks.length) throw new Error("Rollback audit count mismatch.");
    for (const item of removalPlan.checklists) {
      const deleted = await transaction.dailyChecklistItem.deleteMany({
        where: { id: item.id, date: { gte: dbDate(todayKey) }, status: "PENDING", updatedAt: item.updatedAt },
      });
      if (deleted.count !== 1) throw new Error(`Checklist row "${item.checklistCode}" changed during rollback.`);
    }
    const queueDelete = removalPlan.queueItems.length
      ? await transaction.assignmentQueueItem.deleteMany({
          where: { id: { in: removalPlan.queueItems.map((item) => item.id) }, date: { gte: dbDate(todayKey) } },
        })
      : { count: 0 };
    if (queueDelete.count !== removalPlan.queueItems.length) throw new Error("Queue rows changed during rollback.");
    return {
      changed: scope.tasks.length,
      removedChecklists: removalPlan.checklists.length,
      removedQueueItems: queueDelete.count,
    };
  }, { isolationLevel: "Serializable", maxWait: 20_000, timeout: 120_000 });
}

async function printReadiness(
  directUrl: string,
  tomorrowKey: string,
  employeeIds: string[],
): Promise<void> {
  process.env.DATABASE_URL = directUrl;
  const { loadReadinessRows } = await import("@/lib/readiness");
  const rows = await loadReadinessRows(tomorrowKey);
  for (const row of rows.filter((entry) => employeeIds.includes(entry.employeeId))) {
    console.log(`READINESS | ${row.employeeName} | ${row.ready ? "READY" : "BLOCKED"} | ${row.reason} | due=${row.dueTaskCount}`);
  }
}

async function main(): Promise<void> {
  assertScheduleAllowlist();
  const directUrl = directUrlFromEnvironment();
  printTarget(directUrl);
  const options = parseOptions(process.argv.slice(2));
  const now = new Date();
  const ist = currentIstTime(now);
  const todayKey = istDateKey(now);
  const tomorrowKey = dateKey(addDays(dbDate(todayKey), 1));
  console.log(`Current IST: ${ist.toFormat("yyyy-LL-dd HH:mm:ss")} IST`);
  console.log(`Mode: ${options.rollback ? "rollback" : "activate"}; ${options.commit ? "commit requested" : "dry-run"}.`);
  assertCommitTime(options, now);
  if (options.commit && process.env.CONFIRM_PROD !== "YES") {
    throw new Error("Production writes require --commit and CONFIRM_PROD=YES.");
  }

  process.env.DATABASE_URL = directUrl;
  const { PrismaClient } = await import("@prisma/client");
  const prisma: PrismaClient = new PrismaClient({ datasources: { db: { url: directUrl } } });
  try {
    const scope = await loadScope(prisma, tomorrowKey);
    if (options.verify) {
      const actorUserId = await assertActorExists(prisma, options.actorUserId);
      await verifyCommit(prisma, actorUserId, tomorrowKey);
      await printReadiness(directUrl, tomorrowKey, scope.tasks.map(({ employeeId }) => employeeId));
      return;
    }
    if (options.rollback) {
      const rows = await loadRollbackRows(prisma, scope.tasks.map(({ id }) => id), dbDate(todayKey));
      const plan = rollbackRowsToRemove(rows.checklists, rows.queueItems);
      console.log(`Rollback plan: ${scope.tasks.length} tasks; ${plan.checklists.length} checklist rows; ${plan.queueItems.length} queue rows.`);
      if (!options.commit) return;
      const actorUserId = await assertActorExists(prisma, options.actorUserId);
      const result = await commitRollback(prisma, actorUserId, todayKey, tomorrowKey);
      console.log(`Rollback committed: ${result.changed} tasks; ${result.removedChecklists} checklist rows; ${result.removedQueueItems} queue rows.`);
      return;
    }

    const preconditions = printPlan(scope, tomorrowKey, options.setPhone);
    if (!options.commit) return;
    const actorUserId = await assertActorExists(prisma, options.actorUserId);
    if (options.setPhone) {
      await applySetPhone(prisma, scope, actorUserId, options.setPhone);
      const refreshed = await loadScope(prisma, tomorrowKey);
      printPlan(refreshed, tomorrowKey, null);
    }
    const changed = await commitActivation(prisma, actorUserId, todayKey, tomorrowKey);
    console.log(`Activation committed: ${changed} task rows changed.`);
    await verifyCommit(prisma, actorUserId, tomorrowKey);
    await printReadiness(directUrl, tomorrowKey, preconditions.map(({ employeeId }) => employeeId));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error
    ? error.message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[REDACTED DATABASE URL]")
    : "Unknown activation script error.";
  console.error(`SOW activation batch 4 failed: ${message}`);
  process.exitCode = 1;
});
