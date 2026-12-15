import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";

import type { JdEmployee } from "@/lib/domain/jd-parser";
import { normalizeIndianPhone } from "@/lib/domain/phone";
import { dbDate } from "@/lib/dates";
import { rollbackRowsToRemove } from "@/lib/sow-activation-batch";
import { isChecklistCodeSuffixAvailable } from "@/lib/task-codes";
import { logServiceCall } from "@/lib/structured-logging";

type OnboardingDatabase = Pick<
  PrismaClient,
  "$transaction" | "onboardingRun" | "employee" | "employeeChange" | "taskMaster" | "taskMasterChange" | "dailyChecklistItem"
>;

function normalize(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}

function taskCodePrefix(name: string): string {
  return `SOW-${normalize(name).replace(/\s+/g, "-")}-`;
}

function nextTaskCode(existingCodes: string[], name: string): string {
  const prefix = taskCodePrefix(name);
  const suffixes = existingCodes
    .filter((code) => code.startsWith(prefix))
    .map((code) => Number.parseInt(code.slice(prefix.length), 10))
    .filter(Number.isInteger);
  const next = Math.max(0, ...suffixes) + 1;
  return `${prefix}${String(next).padStart(2, "0")}`;
}

export async function runOnboarding(
  database: OnboardingDatabase,
  actorUserId: string,
  targetDate: string,
  employees: JdEmployee[],
) {
  const started = Date.now();
  try {
  const payloadHash = createHash("sha256").update(JSON.stringify(employees)).digest("hex");
  const idempotencyKey = `${payloadHash}:${targetDate}`;
  const existing = await database.onboardingRun.findUnique({ where: { idempotencyKey } });
  if (existing) {
    logServiceCall({ service: "onboarding.run", actorUserId, entityIds: [existing.id], durationMs: Date.now() - started, outcome: "success", counts: { created: 0 } });
    return { duplicate: true as const, run: existing };
  }

  const result = await database.$transaction(async (tx) => {
    let employeeCount = 0;
    let taskCount = 0;
    const createdTaskCodes: string[] = [];

    for (const entry of employees) {
      let employee = entry.matchEmployeeId
        ? await tx.employee.findUnique({
            where: { id: entry.matchEmployeeId },
            select: { id: true, name: true },
          })
        : await tx.employee.findFirst({
            where: { name: { equals: entry.sourceName, mode: "insensitive" } },
            select: { id: true, name: true },
          });

      if (entry.matchStatus === "fuzzy" && !entry.confirmMatch) {
        throw new Error(`AMBIGUOUS_EMPLOYEE:${entry.sourceName}`);
      }

      if (!employee) {
        const phone = String(entry.phone ?? "").trim();
        if (!phone) throw new Error(`TODO_CONFIRM_PHONE:${entry.sourceName}`);
        employee = await tx.employee.create({
          data: {
            name: entry.sourceName,
            phone: normalizeIndianPhone(phone),
            designation: "Employee",
            department: "Operations",
            active: true,
          },
          select: { id: true, name: true },
        });
        employeeCount += 1;
        await tx.employeeChange.create({
          data: {
            employeeId: employee.id,
            actorUserId,
            changes: { created: { from: null, to: employee } },
            reason: "Onboarding wizard",
          },
        });
      }

      const existingTasks = await tx.taskMaster.findMany({
        where: { employeeId: employee.id },
        select: { taskDescription: true },
      });
      const descriptions = new Set(existingTasks.map((task) => normalize(task.taskDescription)));

      for (const task of entry.tasks) {
        if (task.cadence === "AS_REQUIRED") continue;
        if (task.cadence === "CONFIRM" || task.scheduleDetail === "TODO_CONFIRM") {
          throw new Error(`TODO_CONFIRM_TASK:${entry.sourceName}:${task.lineNumber}`);
        }
        if (descriptions.has(normalize(task.description))) continue;

        const existingCodes = await tx.taskMaster.findMany({
          where: { taskCode: { startsWith: taskCodePrefix(entry.sourceName) } },
          select: { taskCode: true },
        });
        const codes = existingCodes.map((row) => row.taskCode);
        let code = nextTaskCode(codes, entry.sourceName);
        while (!(await isChecklistCodeSuffixAvailable(tx, code))) {
          codes.push(code);
          code = nextTaskCode(codes, entry.sourceName);
        }
        const collision = await tx.taskMaster.findUnique({ where: { taskCode: code }, select: { employeeId: true } });
        if (collision && collision.employeeId !== employee.id) {
          throw new Error(`Task code collision: ${code}`);
        }
        if (collision) continue;

        const created = await tx.taskMaster.create({
          data: {
            taskCode: code,
            employeeId: employee.id,
            taskDescription: task.description,
            cadence: task.cadence,
            scheduleDetail: task.scheduleDetail === "TODO_CONFIRM" ? null : task.scheduleDetail,
            active: true,
            startDate: dbDate(targetDate),
            scheduleEffectiveFrom: dbDate(targetDate),
            priority: "MEDIUM",
            escalationThreshold: 2,
          },
          select: { id: true, taskCode: true, taskDescription: true },
        });
        await tx.taskMasterChange.create({
          data: {
            taskMasterId: created.id,
            actorUserId,
            changes: { created: { from: null, to: created } },
            reason: "Onboarding wizard",
          },
        });
        descriptions.add(normalize(task.description));
        taskCount += 1;
        createdTaskCodes.push(code);
      }
    }

    const run = await tx.onboardingRun.create({
      data: {
        idempotencyKey,
        payloadHash,
        targetDate: dbDate(targetDate),
        actorUserId,
        status: "COMPLETED",
        employeeCount,
        taskCount,
        taskCodes: createdTaskCodes,
      },
    });
    return { duplicate: false as const, run };
  }, { isolationLevel: "Serializable" });
  logServiceCall({ service: "onboarding.run", actorUserId, entityIds: [result.run.id], durationMs: Date.now() - started, outcome: "success", counts: { created: result.run.taskCount } });
  return result;
  } catch (error) {
    logServiceCall({ service: "onboarding.run", actorUserId, durationMs: Date.now() - started, outcome: "failed", errorCode: error instanceof Error ? error.message : "UNKNOWN" });
    throw error;
  }
}

export async function revertOnboarding(
  database: OnboardingDatabase,
  idempotencyKey: string,
  actorUserId: string,
) {
  const started = Date.now();
  try {
  const run = await database.onboardingRun.findUnique({ where: { idempotencyKey } });
  if (!run) return { error: "ONBOARDING_RUN_NOT_FOUND" as const };
  if (run.revertedAt) {
    logServiceCall({ service: "onboarding.revert", actorUserId, entityIds: [run.id], durationMs: Date.now() - started, outcome: "success", counts: { updated: 0 } });
    return { duplicate: true as const };
  }

  const taskCodes = run.taskCodes as string[];
  const result = await database.$transaction(async (tx) => {
    const tasks = await tx.taskMaster.findMany({
      where: { taskCode: { in: taskCodes } },
      select: { id: true, taskCode: true },
    });
    const taskIds = tasks.map((task) => task.id);

    const rows = taskIds.length
      ? await tx.dailyChecklistItem.findMany({
          where: { taskMasterId: { in: taskIds }, date: { gte: run.targetDate }, status: "PENDING" },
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
        })
      : [];
    const removable = rollbackRowsToRemove(rows, []).checklists;

    await tx.taskMaster.updateMany({
      where: { id: { in: taskIds } },
      data: { active: false },
    });
    for (const task of tasks) {
      await tx.taskMasterChange.create({
        data: {
          taskMasterId: task.id,
          actorUserId,
          changes: { active: { from: true, to: false } },
          reason: "Revert onboarding run",
        },
      });
    }
    if (removable.length) {
      await tx.dailyChecklistItem.deleteMany({ where: { id: { in: removable.map((item) => item.id) } } });
    }
    await tx.onboardingRun.update({
      where: { idempotencyKey },
      data: { status: "REVERTED", revertedAt: new Date() },
    });

    return { duplicate: false as const, tasksDeactivated: tasks.length, checklistRowsRemoved: removable.length };
  }, { isolationLevel: "Serializable" });
  logServiceCall({ service: "onboarding.revert", actorUserId, entityIds: [run.id], durationMs: Date.now() - started, outcome: "success", counts: { updated: result.tasksDeactivated } });
  return result;
  } catch (error) {
    logServiceCall({ service: "onboarding.revert", actorUserId, durationMs: Date.now() - started, outcome: "failed", errorCode: error instanceof Error ? error.message : "UNKNOWN" });
    throw error;
  }
}
