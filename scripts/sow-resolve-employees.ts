#!/usr/bin/env tsx

import { DateTime } from "luxon";
import type { PrismaClient } from "@prisma/client";

import { dateKey } from "@/lib/dates";
import { nextDueDates } from "@/lib/task-schedule";

const EXPECTED_DATABASE_HOST = "aws-0-ap-northeast-1.pooler.supabase.com";
const EXPECTED_DATABASE_NAME = "postgres";

type EmployeeRow = {
  id: string;
  name: string;
  active: boolean;
  phone: string | null;
  supervisor: { name: string } | null;
};

type TaskRow = {
  taskCode: string;
  taskDescription: string;
  cadence: "DAILY" | "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";
  scheduleDetail: string | null;
  active: boolean;
  scheduleEffectiveFrom: Date | null;
};

type JobLine = {
  number: number;
  description: string;
  cadence: "DAILY" | "WEEKLY" | "AS_PER_REQ" | "UNKNOWN";
  action: "ACTIVATE" | "HOLD" | "EXCLUDE";
  reason?: string;
};

type EmployeeSpec = {
  label: string;
  aliases: readonly string[];
  lines: readonly JobLine[];
  sourceSheetFlag?: string;
};

const EMPLOYEE_SPECS: readonly EmployeeSpec[] = [
  {
    label: "Sonu Nishad",
    aliases: ["Sonu Nishad", "Sonu Kumar", "Sonu"],
    lines: [
      { number: 1, description: "Check gate manpower entry", cadence: "DAILY", action: "ACTIVATE" },
      { number: 2, description: "Check first aid availability", cadence: "WEEKLY", action: "HOLD", reason: "weekday UNKNOWN" },
      { number: 3, description: "Manpower distribution in all departments", cadence: "DAILY", action: "ACTIVATE" },
      { number: 4, description: "Check 5S system in all operations", cadence: "DAILY", action: "ACTIVATE" },
      { number: 5, description: "Check safety points as per system", cadence: "DAILY", action: "ACTIVATE" },
      { number: 6, description: "Take injured worker to doctor", cadence: "AS_PER_REQ", action: "EXCLUDE", reason: "AS PER REQ" },
      { number: 7, description: "Check canteen 5S system", cadence: "DAILY", action: "ACTIVATE" },
      { number: 8, description: "Arrange outside manpower if required", cadence: "UNKNOWN", action: "HOLD", reason: "no frequency" },
    ],
  },
  {
    label: "Om Kumar Choudhury",
    aliases: ["Om Kumar Choudhury", "Om Kumar"],
    sourceSheetFlag: "source sheet is a copy of Rupesh Kumar",
    lines: [
      { number: 1, description: "supervise RM manpower", cadence: "DAILY", action: "ACTIVATE" },
      { number: 2, description: "supervise pulverizers, shredder, dryer, pucks machine", cadence: "DAILY", action: "ACTIVATE" },
      { number: 3, description: "supervise RM unloading", cadence: "DAILY", action: "ACTIVATE" },
      { number: 4, description: "RM processing and segregation", cadence: "DAILY", action: "ACTIVATE" },
      { number: 5, description: "supervise all RM-processing machines", cadence: "DAILY", action: "ACTIVATE" },
      { number: 6, description: "maintain 5S in R/M", cadence: "DAILY", action: "ACTIVATE" },
      { number: 7, description: "manage usable/unusable material locations", cadence: "DAILY", action: "ACTIVATE" },
      { number: 8, description: "prepare daily checklist and post in group on time", cadence: "DAILY", action: "ACTIVATE" },
    ],
  },
  {
    label: "Deb Kumar Nag",
    aliases: ["Deb Kumar Nag"],
    lines: [
      { number: 1, description: "Maintain 5S in production area", cadence: "DAILY", action: "ACTIVATE" },
      { number: 2, description: "All furnace conditions ok", cadence: "DAILY", action: "ACTIVATE" },
      { number: 3, description: "Good production within proper batch", cadence: "DAILY", action: "ACTIVATE" },
      { number: 4, description: "Post production info in proper groups", cadence: "DAILY", action: "ACTIVATE" },
      { number: 5, description: "Furnace area machine installation/drawing", cadence: "AS_PER_REQ", action: "EXCLUDE", reason: "AS PER REQ" },
      { number: 6, description: "Check fuel (LDO, wooden pallet) suitability", cadence: "DAILY", action: "ACTIVATE" },
      { number: 7, description: "Guide maintenance issues", cadence: "DAILY", action: "EXCLUDE", reason: "ALREADY ACTIVE" },
      { number: 8, description: "Maintain recovery, batch, input/output variations", cadence: "DAILY", action: "ACTIVATE" },
      { number: 9, description: "Handle production people (operator/contractor/helper/scaleman/supervisor)", cadence: "DAILY", action: "ACTIVATE" },
      { number: 10, description: "Prepare daily checklist and post in group", cadence: "DAILY", action: "ACTIVATE" },
      { number: 11, description: "Forklift supervision", cadence: "DAILY", action: "EXCLUDE", reason: "ALREADY ACTIVE" },
      { number: 12, description: "Manage crucibles, rotors, shafts and their life", cadence: "DAILY", action: "ACTIVATE" },
    ],
  },
] as const;

function directUrlFromEnvironment(): string {
  const configured = process.env.DIRECT_URL;
  if (!configured?.trim()) {
    throw new Error("DIRECT_URL is required in the environment; this resolver never reads .env.");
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

function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function maskPhone(phone: string | null): string {
  if (!phone) return "null";
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 4) return "****";
  return `${"*".repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}

function levenshtein(a: string, b: string): number {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    for (let j = 0; j <= b.length; j += 1) previous[j] = current[j];
  }
  return previous[b.length];
}

function fuzzyScore(name: string, alias: string): number {
  const normalizedName = normalizeName(name);
  const normalizedAlias = normalizeName(alias);
  if (normalizedName === normalizedAlias) return 1;
  if (normalizedName.includes(normalizedAlias) || normalizedAlias.includes(normalizedName)) return 0.9;
  const longest = Math.max(normalizedName.length, normalizedAlias.length);
  return longest ? 1 - levenshtein(normalizedName, normalizedAlias) / longest : 0;
}

function printCandidate(label: string, employee: EmployeeRow): void {
  console.log(
    `${label} | id=${employee.id} | name=${employee.name} | active=${employee.active} | phone=${maskPhone(employee.phone)} | supervisor=${employee.supervisor?.name ?? "null"}`,
  );
}

function resolveEmployee(spec: EmployeeSpec, employees: EmployeeRow[]): EmployeeRow | null {
  const exact = employees.filter((employee) =>
    spec.aliases.some((alias) => normalizeName(employee.name) === normalizeName(alias)),
  );
  if (exact.length === 1) {
    console.log(`RESOLVED | ${spec.label} | resolution=exact | alias=${spec.aliases.find((alias) => normalizeName(exact[0].name) === normalizeName(alias))}`);
    printCandidate("EMPLOYEE", exact[0]);
    return exact[0];
  }
  if (exact.length > 1) {
    console.log(`AMBIGUOUS EXACT | ${spec.label}`);
    for (const employee of exact) printCandidate("CANDIDATE", employee);
    throw new Error(`Multiple exact candidates for ${spec.label}; stop and paste the resolver output.`);
  }

  const fuzzy = employees
    .map((employee) => ({
      employee,
      score: Math.max(...spec.aliases.map((alias) => fuzzyScore(employee.name, alias))),
    }))
    .filter(({ score }) => score >= 0.72)
    .sort((a, b) => b.score - a.score);
  if (fuzzy.length === 1) {
    console.log(`RESOLVED | ${spec.label} | resolution=fuzzy | confidence=${fuzzy[0].score.toFixed(2)}`);
    printCandidate("EMPLOYEE", fuzzy[0].employee);
    return fuzzy[0].employee;
  }
  if (fuzzy.length > 1) {
    console.log(`AMBIGUOUS FUZZY | ${spec.label}`);
    for (const candidate of fuzzy) {
      printCandidate(`CANDIDATE confidence=${candidate.score.toFixed(2)}`, candidate.employee);
    }
    throw new Error(`Multiple fuzzy candidates for ${spec.label}; stop and paste the resolver output.`);
  }

  console.log(`MISSING_EMPLOYEE | ${spec.label}`);
  return null;
}

function normalizeDescription(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function descriptionSimilarity(line: string, taskDescription: string): number {
  const normalizedLine = normalizeDescription(line);
  const normalizedTask = normalizeDescription(taskDescription);
  if (normalizedLine === normalizedTask) return 1;
  if (normalizedLine.includes(normalizedTask) || normalizedTask.includes(normalizedLine)) return 0.95;
  const lineTokens = new Set(normalizedLine.split(" ").filter(Boolean));
  const taskTokens = new Set(normalizedTask.split(" ").filter(Boolean));
  const intersection = [...lineTokens].filter((token) => taskTokens.has(token)).length;
  const union = new Set([...lineTokens, ...taskTokens]).size;
  return union ? intersection / union : 0;
}

function matchLine(line: JobLine, tasks: TaskRow[]): TaskRow | null {
  const matches = tasks
    .map((task) => ({ task, score: descriptionSimilarity(line.description, task.taskDescription) }))
    .sort((a, b) => b.score - a.score);
  const best = matches[0];
  if (!best || best.score < 0.65) {
    console.log(`MISSING_IN_DB | ${line.number} ${line.description}`);
    return null;
  }
  console.log(`MATCH | line=${line.number} | taskCode=${best.task.taskCode} | confidence=${best.score.toFixed(2)} | description=${best.task.taskDescription}`);
  return best.task;
}

function currentIstDate(): DateTime {
  return DateTime.fromJSDate(new Date(), { zone: "UTC" }).setZone("Asia/Kolkata");
}

async function main(): Promise<void> {
  const directUrl = directUrlFromEnvironment();
  printTarget(directUrl);
  const { PrismaClient } = await import("@prisma/client");
  const prisma: PrismaClient = new PrismaClient({ datasources: { db: { url: directUrl } } });
  try {
    const employees = await prisma.employee.findMany({
      select: {
        id: true,
        name: true,
        active: true,
        phone: true,
        supervisor: { select: { name: true } },
      },
    });
    const tomorrowKey = dateKey(currentIstDate().plus({ days: 1 }).toJSDate());
    console.log(`Resolver target date: tomorrow IST=${tomorrowKey}`);
    console.log("MODE | read-only; no writes");

    for (const spec of EMPLOYEE_SPECS) {
      console.log(`\nEMPLOYEE SPEC | ${spec.label}`);
      if (spec.sourceSheetFlag) console.log(`SOURCE-SHEET-FLAG | ${spec.sourceSheetFlag}`);
      const employee = resolveEmployee(spec, employees);
      if (!employee) continue;

      const tasks = await prisma.taskMaster.findMany({
        where: { employeeId: employee.id },
        select: {
          taskCode: true,
          taskDescription: true,
          cadence: true,
          scheduleDetail: true,
          active: true,
          scheduleEffectiveFrom: true,
        },
        orderBy: { taskCode: "asc" },
      });
      console.log(`TASKMASTER COUNT | ${tasks.length}`);
      for (const task of tasks) {
        console.log(
          `TASKMASTER | ${task.taskCode} | description=${task.taskDescription} | cadence=${task.cadence} | scheduleDetail=${task.scheduleDetail ?? "null"} | active=${task.active} | scheduleEffectiveFrom=${task.scheduleEffectiveFrom ? dateKey(task.scheduleEffectiveFrom) : "null"}`,
        );
      }

      console.log("READY-TO-PASTE BATCH-4 TABLE");
      console.log("employeeName | employeeId | taskCode | cadence | scheduleDetail | firstDueDate");
      for (const line of spec.lines) {
        if (line.action !== "ACTIVATE") {
          console.log(`HELD_OR_EXCLUDED | line=${line.number} | ${line.description} | ${line.action} | ${line.reason ?? ""}`);
          continue;
        }
        const task = matchLine(line, tasks);
        if (!task) {
          console.log(`TODO_CONFIRM | ${employee.name} | ${employee.id} | TODO_CONFIRM | TODO_CONFIRM | TODO_CONFIRM | TODO_CONFIRM`);
          continue;
        }
        const firstDue = nextDueDates({
          cadence: task.cadence,
          scheduleDetail: task.scheduleDetail,
        }, tomorrowKey, 1)[0];
        console.log(
          `${employee.name} | ${employee.id} | ${task.taskCode} | ${task.cadence} | ${task.scheduleDetail ?? "null"} | ${firstDue ?? "TODO_CONFIRM"}`,
        );
      }
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[REDACTED DATABASE URL]") : "Unknown resolver error.";
  console.error(`SOW resolver failed: ${message}`);
  process.exitCode = 1;
});
