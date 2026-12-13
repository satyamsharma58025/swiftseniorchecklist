import { randomUUID } from "node:crypto";

import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { addDays, dbDate, istDateKey } from "@/lib/dates";
import { updateEmployee } from "@/lib/services/employee-service";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const postgresIntegration = describe.skipIf(!testDatabaseUrl);

postgresIntegration("employee service against real PostgreSQL", () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    if (!testDatabaseUrl) throw new Error("TEST_DATABASE_URL is required");
    const hostname = new URL(testDatabaseUrl).hostname;
    if (!["localhost", "127.0.0.1", "postgres"].includes(hostname)) {
      throw new Error(`Refusing non-local TEST_DATABASE_URL host: ${hostname}`);
    }
    prisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("propagates phone changes only to PENDING future checklist rows", async () => {
    const suffix = randomUUID().replace(/-/g, "").slice(0, 10);
    const employee = await prisma.employee.create({
      data: { name: `Phone Test ${suffix}`, designation: "Test", department: "Test", active: true },
    });
    const task = await prisma.taskMaster.create({
      data: {
        taskCode: `PHONE-${suffix}`,
        employeeId: employee.id,
        taskDescription: "Phone propagation test",
        cadence: "DAILY",
        active: true,
        priority: "MEDIUM",
      },
    });
    const today = dbDate(istDateKey());
    const pendingDate = addDays(today, 1);
    const doneDate = addDays(today, 2);
    const pending = await prisma.dailyChecklistItem.create({
      data: {
        checklistCode: `CL-${suffix}-P`,
        date: pendingDate,
        taskMasterId: task.id,
        employeeName: employee.name,
        employeePhone: "+910000000001",
        taskDescription: task.taskDescription,
        supervisorName: "Test Manager",
        escalationThreshold: 2,
        priority: "MEDIUM",
        status: "PENDING",
      },
    });
    const done = await prisma.dailyChecklistItem.create({
      data: {
        checklistCode: `CL-${suffix}-D`,
        date: doneDate,
        taskMasterId: task.id,
        employeeName: employee.name,
        employeePhone: "+910000000001",
        taskDescription: task.taskDescription,
        supervisorName: "Test Manager",
        escalationThreshold: 2,
        priority: "MEDIUM",
        status: "DONE",
      },
    });

    try {
      const result = await updateEmployee(prisma, employee.id, "test-actor", { phone: "9876543210" });
      const rows = await prisma.dailyChecklistItem.findMany({
        where: { id: { in: [pending.id, done.id] } },
        select: { id: true, employeePhone: true },
      });

      expect(result?.propagated).toBe(1);
      expect(rows.find((row) => row.id === pending.id)?.employeePhone).toBe("+919876543210");
      expect(rows.find((row) => row.id === done.id)?.employeePhone).toBe("+910000000001");
      expect(await prisma.employeeChange.count({ where: { employeeId: employee.id } })).toBe(1);
    } finally {
      await prisma.dailyChecklistItem.deleteMany({ where: { taskMasterId: task.id } });
      await prisma.employeeChange.deleteMany({ where: { employeeId: employee.id } });
      await prisma.taskMaster.delete({ where: { id: task.id } });
      await prisma.employee.delete({ where: { id: employee.id } });
    }
  });
});
