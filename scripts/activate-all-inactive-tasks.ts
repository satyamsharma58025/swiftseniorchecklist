#!/usr/bin/env tsx

import { randomUUID } from "node:crypto";

import { DateTime } from "luxon";
import type { PrismaClient } from "@prisma/client";

import { toWhatsAppNumber } from "@/lib/business-logic";
import { addDays, dbDate, dateKey, istDateKey } from "@/lib/dates";
import {
  commitBulkActivation,
  loadBulkActivationPlan,
  loadBulkRollbackPlan,
  rollbackBulkActivation,
  verifyBulkActivation,
  type BulkActivationPlan,
} from "@/lib/services/bulk-activation-service";
import { updateEmployee } from "@/lib/services/employee-service";

const EXPECTED_DATABASE_HOST = "aws-0-ap-northeast-1.pooler.supabase.com";
const EXPECTED_DATABASE_NAME = "postgres";

type SetPhone = { name: string; phone: string };

type Options = {
  commit: boolean;
  rollback: boolean;
  verify: boolean;
  allowEarly: boolean;
  actorUserId: string | null;
  runId: string | null;
  setPhone: SetPhone | null;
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
    !arg.startsWith("--run-id=") &&
    !arg.startsWith("--set-phone="),
  );
  if (invalid.length) {
    throw new Error("Usage: tsx scripts/activate-all-inactive-tasks.ts [--rollback --run-id=<id>] [--verify --run-id=<id> --actor-user-id=<id>] [--commit --actor-user-id=<id> --allow-early] [--set-phone=\"Full Name=+91...\"]");
  }
  const actorArgs = args.filter((arg) => arg.startsWith("--actor-user-id="));
  const actorUserId = actorArgs[0]?.slice("--actor-user-id=".length) ?? null;
  if (actorArgs.length > 1 || actorUserId === "") {
    throw new Error("Provide at most one non-empty --actor-user-id=<id>.");
  }
  const runArgs = args.filter((arg) => arg.startsWith("--run-id="));
  const runId = runArgs[0]?.slice("--run-id=".length) ?? null;
  if (runArgs.length > 1 || runId === "") throw new Error("Provide at most one non-empty --run-id=<id>.");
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
  const commit = args.includes("--commit");
  const rollback = args.includes("--rollback");
  const verify = args.includes("--verify");
  if (verify && (commit || rollback || setPhone)) {
    throw new Error("--verify cannot be combined with --commit, --rollback, or --set-phone.");
  }
  if (rollback && setPhone) throw new Error("--set-phone is only supported for activation.");
  if ((verify || rollback) && !runId) throw new Error("--verify and --rollback require --run-id=<id>.");
  if ((verify || rollback) && !actorUserId) throw new Error("--verify and --rollback require --actor-user-id=<id>.");
  return {
    commit,
    rollback,
    verify,
    allowEarly: args.includes("--allow-early"),
    actorUserId,
    runId,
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

function printPlan(plan: BulkActivationPlan): void {
  console.log(`PLAN | activatable=${plan.activatable.length} skipped=${plan.skipped.length} total=${plan.items.length}`);
  for (const item of plan.items) {
    const task = item.task;
    const oldSchedule = `${task.cadence}/${task.scheduleDetail ?? "no-detail"}`;
    const newSchedule = `${item.policy.cadence}/${item.policy.scheduleDetail ?? "no-detail"}`;
    const action = item.skipReason ? `SKIP ${item.skipReason}` : "ACTIVATE";
    console.log(
      `${action} | ${task.taskCode} | ${task.employeeName} | ${oldSchedule} -> ${newSchedule} | defaulted=${item.policy.defaulted} | ${item.policy.note}`,
    );
    if (item.phoneWarning) {
      console.log(`WARN NO VALID PHONE | ${task.employeeName} | ${task.taskCode}`);
    }
  }
}

async function assertActorExists(prisma: PrismaClient, actorUserId: string | null): Promise<string> {
  if (!actorUserId) throw new Error("Production writes require --actor-user-id=<id>.");
  const actor = await prisma.user.findUnique({ where: { id: actorUserId }, select: { id: true } });
  if (!actor) throw new Error("The requested audit actor does not exist.");
  return actor.id;
}

async function applySetPhone(
  prisma: PrismaClient,
  plan: BulkActivationPlan,
  actorUserId: string,
  setPhone: SetPhone,
): Promise<void> {
  const item = plan.items.find((candidate) => candidate.task.employeeName === setPhone.name);
  if (!item) throw new Error(`--set-phone name "${setPhone.name}" is not in the inactive-task plan.`);
  if (!toWhatsAppNumber(setPhone.phone)) throw new Error(`--set-phone phone for "${setPhone.name}" is invalid.`);
  await updateEmployee(
    prisma,
    item.task.employeeId,
    actorUserId,
    { phone: setPhone.phone },
    "Activate all inactive tasks phone update",
  );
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
  const directUrl = directUrlFromEnvironment();
  printTarget(directUrl);
  const options = parseOptions(process.argv.slice(2));
  const now = new Date();
  const ist = currentIstTime(now);
  const todayKey = istDateKey(now);
  const tomorrowKey = dateKey(addDays(dbDate(todayKey), 1));
  console.log(`Current IST: ${ist.toFormat("yyyy-LL-dd HH:mm:ss")} IST`);
  console.log(`Mode: ${options.rollback ? "rollback" : options.verify ? "verify" : "activate"}; ${options.commit ? "commit requested" : "dry-run"}.`);
  assertCommitTime(options, now);
  if (options.commit && process.env.CONFIRM_PROD !== "YES") {
    throw new Error("Production writes require --commit and CONFIRM_PROD=YES.");
  }

  process.env.DATABASE_URL = directUrl;
  const { PrismaClient } = await import("@prisma/client");
  const prisma: PrismaClient = new PrismaClient({ datasources: { db: { url: directUrl } } });
  try {
    if (options.verify) {
      const actorUserId = await assertActorExists(prisma, options.actorUserId);
      const result = await verifyBulkActivation(prisma, actorUserId, options.runId!);
      console.log(`VERIFY | tasks=${result.taskCount} audits=${result.auditCount}`);
      await printReadiness(directUrl, tomorrowKey, result.employeeIds);
      return;
    }

    if (options.rollback) {
      const actorUserId = await assertActorExists(prisma, options.actorUserId);
      const plan = await loadBulkRollbackPlan(
        prisma,
        actorUserId,
        options.runId!,
        todayKey,
      );
      console.log(`ROLLBACK PLAN | tasks=${plan.tasks.length} checklists=${plan.checklists.length} queues=${plan.queueItems.length}`);
      if (!options.commit) return;
      const result = await rollbackBulkActivation(
        prisma,
        actorUserId,
        options.runId!,
        todayKey,
      );
      console.log(`ROLLBACK COMMITTED | tasks=${result.changed} checklists=${result.removedChecklists} queues=${result.removedQueueItems}`);
      return;
    }

    let plan = await loadBulkActivationPlan(prisma);
    printPlan(plan);
    if (!options.commit) return;

    const actorUserId = await assertActorExists(prisma, options.actorUserId);
    if (options.setPhone) {
      await applySetPhone(prisma, plan, actorUserId, options.setPhone);
      plan = await loadBulkActivationPlan(prisma);
      printPlan(plan);
    }

    const activationRunId = randomUUID();
    const runStartedAt = new Date();
    const changed = await commitBulkActivation(
      prisma,
      plan,
      actorUserId,
      tomorrowKey,
      activationRunId,
      runStartedAt,
    );
    console.log(`ACTIVATION COMMITTED | runId=${activationRunId} taskChanges=${changed}`);
    const verified = await verifyBulkActivation(prisma, actorUserId, activationRunId);
    console.log(`VERIFY | tasks=${verified.taskCount} audits=${verified.auditCount}`);
    await printReadiness(directUrl, tomorrowKey, verified.employeeIds);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error
    ? error.message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[REDACTED DATABASE URL]")
    : "Unknown activation script error.";
  console.error(`Bulk inactive-task activation failed: ${message}`);
  process.exitCode = 1;
});
