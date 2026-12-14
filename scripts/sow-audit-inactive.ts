#!/usr/bin/env tsx

import type { PrismaClient } from "@prisma/client";

import { toWhatsAppNumber } from "@/lib/business-logic";
import { deriveInactiveTaskReason } from "@/lib/domain/inactive-task-reason";

const EXPECTED_DATABASE_HOST = "aws-0-ap-northeast-1.pooler.supabase.com";
const EXPECTED_DATABASE_NAME = "postgres";

function directUrlFromEnvironment(): string {
  const configured = process.env.DIRECT_URL;
  if (!configured?.trim()) {
    throw new Error("DIRECT_URL is required in the environment; this audit never reads .env.");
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
  console.log(`Target database: host=${host} database=${database} port=${port}`);
  if (host !== EXPECTED_DATABASE_HOST || database !== EXPECTED_DATABASE_NAME || port !== "5432") {
    throw new Error("Unexpected database target; refusing to continue.");
  }
}

function maskPhone(phone: string | null): string {
  if (!phone) return "null";
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 4) return "****";
  return `${"*".repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}

async function main(): Promise<void> {
  const directUrl = directUrlFromEnvironment();
  printTarget(directUrl);
  const { PrismaClient } = await import("@prisma/client");
  const prisma: PrismaClient = new PrismaClient({ datasources: { db: { url: directUrl } } });
  try {
    const [inactiveTasks, activeEmployees] = await Promise.all([
      prisma.taskMaster.findMany({
        where: {
          active: false,
          taskCode: { not: { startsWith: "MANUAL-" } },
        },
        select: {
          taskCode: true,
          taskDescription: true,
          cadence: true,
          scheduleDetail: true,
          employee: {
            select: {
              id: true,
              name: true,
              active: true,
              phone: true,
            },
          },
          pauses: { select: { id: true } },
        },
        orderBy: [{ employee: { name: "asc" } }, { taskCode: "asc" }],
      }),
      prisma.employee.findMany({
        where: { active: true, taskMasters: { some: { active: true } } },
        select: {
          id: true,
          name: true,
          phone: true,
          taskMasters: {
            where: { active: true },
            select: { taskCode: true },
            orderBy: { taskCode: "asc" },
          },
        },
        orderBy: { name: "asc" },
      }),
    ]);

    const reasonTotals = new Map<string, number>();
    const tasksByEmployee = new Map<string, typeof inactiveTasks>();
    for (const task of inactiveTasks) {
      const key = task.employee.id;
      const current = tasksByEmployee.get(key) ?? [];
      current.push(task);
      tasksByEmployee.set(key, current);
    }

    console.log("MODE | SELECT-only audit; no writes");
    console.log(`INACTIVE TASKS | total=${inactiveTasks.length}`);
    for (const [employeeId, tasks] of tasksByEmployee) {
      const employee = tasks[0].employee;
      console.log(`\nEMPLOYEE | ${employee.name} | id=${employeeId} | active=${employee.active} | phone=${maskPhone(employee.phone)}`);
      for (const task of tasks) {
        const reason = deriveInactiveTaskReason({
          employeeActive: employee.active,
          cadence: task.cadence,
          scheduleDetail: task.scheduleDetail,
          description: task.taskDescription,
          hasPause: task.pauses.length > 0,
        });
        reasonTotals.set(reason, (reasonTotals.get(reason) ?? 0) + 1);
        console.log(
          `TASK | ${task.taskCode} | ${task.taskDescription} | cadence=${task.cadence} | scheduleDetail=${task.scheduleDetail ?? "null"} | reason=${reason}`,
        );
      }
    }

    console.log("\nREASON TOTALS");
    for (const reason of ["EMPLOYEE_INACTIVE", "NO_SCHEDULE_DETAIL", "AS_PER_REQ_OR_BLANK", "PAUSED", "OTHER"]) {
      console.log(`${reason} | ${reasonTotals.get(reason) ?? 0}`);
    }

    console.log("\nACTIVE EMPLOYEES WITH NO VALID PHONE");
    const invalidPhoneEmployees = activeEmployees.filter((employee) => !toWhatsAppNumber(employee.phone));
    for (const employee of invalidPhoneEmployees) {
      console.log(
        `EMPLOYEE | ${employee.name} | id=${employee.id} | phone=${maskPhone(employee.phone)} | activeTasks=${employee.taskMasters.map(({ taskCode }) => taskCode).join(",")}`,
      );
    }
    console.log(`ACTIVE_EMPLOYEE_NO_VALID_PHONE_TOTAL | ${invalidPhoneEmployees.length}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error
    ? error.message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[REDACTED DATABASE URL]")
    : "Unknown audit error.";
  console.error(`SOW inactive audit failed: ${message}`);
  process.exitCode = 1;
});
