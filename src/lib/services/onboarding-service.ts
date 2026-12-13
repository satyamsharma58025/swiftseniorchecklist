import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";

import type { JdEmployee } from "@/lib/domain/jd-parser";
import { dbDate } from "@/lib/dates";

type OnboardingDatabase = Pick<PrismaClient, "$transaction" | "onboardingRun" | "employee" | "taskMaster">;

function normalize(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}

function taskCode(name: string, sequence: number): string {
  return `SOW-${normalize(name).replace(/\s+/g, "-")}-${String(sequence).padStart(2, "0")}`;
}

export async function runOnboarding(
  database: OnboardingDatabase,
  actorUserId: string,
  targetDate: string,
  employees: JdEmployee[],
) {
  const payloadHash = createHash("sha256").update(JSON.stringify(employees)).digest("hex");
  const idempotencyKey = `${payloadHash}:${targetDate}`;
  const existing = await database.onboardingRun.findUnique({ where: { idempotencyKey } });
  if (existing) return { duplicate: true as const, run: existing };

  return database.$transaction(async (tx) => {
    let employeeCount = 0;
    let taskCount = 0;

    for (const entry of employees) {
      let employee = await tx.employee.findFirst({
        where: { name: { equals: entry.sourceName, mode: "insensitive" } },
        select: { id: true, name: true },
      });
      if (!employee) {
        employee = await tx.employee.create({
          data: {
            name: entry.sourceName,
            designation: "Employee",
            department: "Operations",
            active: true,
          },
          select: { id: true, name: true },
        });
        employeeCount += 1;
      }

      const existingTasks = await tx.taskMaster.findMany({
        where: { employeeId: employee.id },
        select: { taskDescription: true },
      });
      const descriptions = new Set(existingTasks.map((task) => normalize(task.taskDescription)));

      for (const task of entry.tasks) {
        if (task.cadence === "AS_REQUIRED" || task.cadence === "CONFIRM" || task.scheduleDetail === "TODO_CONFIRM") continue;
        if (descriptions.has(normalize(task.description))) continue;

        const code = taskCode(entry.sourceName, task.lineNumber);
        const collision = await tx.taskMaster.findUnique({ where: { taskCode: code }, select: { employeeId: true } });
        if (collision && collision.employeeId !== employee.id) {
          throw new Error(`Task code collision: ${code}`);
        }
        if (collision) continue;

        await tx.taskMaster.create({
          data: {
            taskCode: code,
            employeeId: employee.id,
            taskDescription: task.description,
            cadence: task.cadence,
            scheduleDetail: task.scheduleDetail === "TODO_CONFIRM" ? null : task.scheduleDetail,
            active: true,
            priority: "MEDIUM",
            escalationThreshold: 2,
          },
        });
        descriptions.add(normalize(task.description));
        taskCount += 1;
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
      },
    });
    return { duplicate: false as const, run };
  }, { isolationLevel: "Serializable" });
}
