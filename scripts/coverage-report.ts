#!/usr/bin/env tsx

import * as XLSX from "xlsx";

import { parseJobDescriptionWorkbook } from "@/lib/domain/jd-parser";
import { prisma } from "@/lib/prisma";

function normalize(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("Usage: npx tsx scripts/coverage-report.ts <job-description.xls>");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for the read-only coverage report.");

  const workbook = XLSX.readFile(file, { cellDates: true, cellFormula: false });
  const parsed = parseJobDescriptionWorkbook(workbook);
  const employees = await prisma.employee.findMany({
    where: { active: true },
    select: { id: true, name: true },
  });
  const tasks = await prisma.taskMaster.findMany({
    where: { employeeId: { in: employees.map((employee) => employee.id) } },
    select: { employeeId: true, taskCode: true, taskDescription: true, active: true },
  });
  const employeeByName = new Map(employees.map((employee) => [normalize(employee.name), employee]));
  const tasksByEmployee = new Map<string, typeof tasks>();
  for (const task of tasks) {
    const current = tasksByEmployee.get(task.employeeId) ?? [];
    current.push(task);
    tasksByEmployee.set(task.employeeId, current);
  }

  console.log("EMPLOYEE | JD_LINES | ACTIVE | INACTIVE | SKIPPED | MISSING");
  for (const entry of parsed) {
    const employee = employeeByName.get(normalize(entry.sourceName));
    if (!employee) {
      console.log(`${entry.sourceName} | ${entry.tasks.length} | 0 | 0 | 0 | ${entry.tasks.length}`);
      continue;
    }
    const existing = tasksByEmployee.get(employee.id) ?? [];
    const descriptions = new Map(existing.map((task) => [normalize(task.taskDescription), task]));
    let active = 0;
    let inactive = 0;
    let skipped = 0;
    let missing = 0;
    for (const line of entry.tasks) {
      if (line.cadence === "AS_REQUIRED" || line.cadence === "CONFIRM" || line.scheduleDetail === "TODO_CONFIRM") {
        skipped += 1;
        continue;
      }
      const task = descriptions.get(normalize(line.description));
      if (!task) missing += 1;
      else if (task.active) active += 1;
      else inactive += 1;
    }
    console.log(`${entry.sourceName} | ${entry.tasks.length} | ${active} | ${inactive} | ${skipped} | ${missing}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
