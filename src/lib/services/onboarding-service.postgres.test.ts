import { randomUUID } from "node:crypto";

import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { addDays, dbDate, istDateKey } from "@/lib/dates";
import { revertOnboarding, runOnboarding } from "@/lib/services/onboarding-service";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const postgresIntegration = describe.skipIf(!testDatabaseUrl);

postgresIntegration("onboarding service against real PostgreSQL", () => {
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

  it("makes a repeated activation a zero-write idempotent no-op", async () => {
    const suffix = randomUUID().replace(/-/g, "").slice(0, 8);
    const employeeName = `Onboarding ${suffix}`;
    const targetDate = istDateKey(addDays(dbDate(istDateKey()), 1));
    const payload = [{
      sheetName: "Test",
      sourceName: employeeName,
      nameCell: `Employee Name : ${employeeName}`,
      phone: "+910000000001",
      matchStatus: "create" as const,
      tasks: [{
        lineNumber: 1,
        description: "Verify onboarding",
        cadence: "DAILY" as const,
        frequencyText: "DAILY",
        scheduleDetail: null,
      }],
    }];

    try {
      const first = await runOnboarding(prisma, "test-actor", targetDate, payload);
      const second = await runOnboarding(prisma, "test-actor", targetDate, payload);
      const employee = await prisma.employee.findFirst({ where: { name: employeeName } });
      const tasks = employee ? await prisma.taskMaster.findMany({ where: { employeeId: employee.id } }) : [];

      expect(first.duplicate).toBe(false);
      expect(second.duplicate).toBe(true);
      expect(first.run.employeeCount).toBe(1);
      expect(first.run.taskCount).toBe(1);
      expect(tasks).toHaveLength(1);
      expect(tasks[0].scheduleEffectiveFrom?.toISOString()).toBe(dbDate(targetDate).toISOString());
      expect(await prisma.employeeChange.count({ where: { employeeId: employee!.id } })).toBe(1);
      expect(await prisma.taskMasterChange.count({ where: { taskMasterId: tasks[0].id } })).toBe(1);
    } finally {
      const employee = await prisma.employee.findFirst({ where: { name: employeeName } });
      if (employee) {
        const tasks = await prisma.taskMaster.findMany({ where: { employeeId: employee.id }, select: { id: true } });
        await prisma.taskMasterChange.deleteMany({ where: { taskMasterId: { in: tasks.map((task) => task.id) } } });
        await prisma.employeeChange.deleteMany({ where: { employeeId: employee.id } });
        await prisma.taskMaster.deleteMany({ where: { employeeId: employee.id } });
        await prisma.employee.delete({ where: { id: employee.id } });
      }
      await prisma.onboardingRun.deleteMany({ where: { actorUserId: "test-actor" } });
    }
  });

  it("reverts only untouched pending checklist rows", async () => {
    const suffix = randomUUID().replace(/-/g, "").slice(0, 8);
    const employeeName = `Revert ${suffix}`;
    const targetDate = istDateKey(addDays(dbDate(istDateKey()), 1));
    const payload = [{
      sheetName: "Test",
      sourceName: employeeName,
      nameCell: `Employee Name : ${employeeName}`,
      phone: "+910000000001",
      matchStatus: "create" as const,
      tasks: [{
        lineNumber: 1,
        description: "Verify revert",
        cadence: "DAILY" as const,
        frequencyText: "DAILY",
        scheduleDetail: null,
      }],
    }];

    try {
      const activated = await runOnboarding(prisma, "test-actor", targetDate, payload);
      const employee = await prisma.employee.findFirst({ where: { name: employeeName } });
      const task = await prisma.taskMaster.findFirst({ where: { employeeId: employee!.id } });
      await prisma.dailyChecklistItem.create({
        data: {
          checklistCode: `CL-${suffix}-R`,
          date: dbDate(targetDate),
          taskMasterId: task!.id,
          employeeName,
          employeePhone: "+910000000001",
          taskDescription: task!.taskDescription,
          supervisorName: "Test Manager",
          escalationThreshold: 2,
          priority: "MEDIUM",
          status: "PENDING",
        },
      });

      const reverted = await revertOnboarding(prisma, activated.run.idempotencyKey, "test-actor");
      const storedTask = await prisma.taskMaster.findUnique({ where: { id: task!.id } });
      const pendingCount = await prisma.dailyChecklistItem.count({ where: { taskMasterId: task!.id } });

      expect(reverted).toMatchObject({ duplicate: false, tasksDeactivated: 1, checklistRowsRemoved: 1 });
      expect(storedTask?.active).toBe(false);
      expect(pendingCount).toBe(0);
    } finally {
      const employee = await prisma.employee.findFirst({ where: { name: employeeName } });
      if (employee) {
        const tasks = await prisma.taskMaster.findMany({ where: { employeeId: employee.id }, select: { id: true } });
        await prisma.dailyChecklistItem.deleteMany({ where: { taskMasterId: { in: tasks.map((task) => task.id) } } });
        await prisma.taskMasterChange.deleteMany({ where: { taskMasterId: { in: tasks.map((task) => task.id) } } });
        await prisma.employeeChange.deleteMany({ where: { employeeId: employee.id } });
        await prisma.taskMaster.deleteMany({ where: { employeeId: employee.id } });
        await prisma.employee.delete({ where: { id: employee.id } });
      }
      await prisma.onboardingRun.deleteMany({ where: { actorUserId: "test-actor" } });
    }
  });
});
