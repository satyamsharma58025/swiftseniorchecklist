import { randomUUID } from "node:crypto";

import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { addDays, dateKey, dbDate, istDateKey } from "@/lib/dates";
import {
  commitBulkActivation,
  loadBulkActivationPlan,
  rollbackBulkActivation,
  verifyBulkActivation,
} from "@/lib/services/bulk-activation-service";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const postgresIntegration = describe.skipIf(!testDatabaseUrl);

postgresIntegration("bulk activation service against real PostgreSQL", () => {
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

  it("dry-runs, commits once, verifies, and rolls back only run-owned rows", async () => {
    const suffix = randomUUID().replace(/-/g, "").slice(0, 10);
    const activeEmployee = await prisma.employee.create({
      data: {
        name: `Active ${suffix}`,
        designation: "Test",
        department: "Test",
        phone: "9876543210",
        active: true,
      },
    });
    const inactiveEmployee = await prisma.employee.create({
      data: {
        name: `Inactive ${suffix}`,
        designation: "Test",
        department: "Test",
        active: false,
      },
    });
    const taskCodes = [
      `BULK-${suffix}-DAILY`,
      `MANUAL-${suffix}-TASK`,
      `BULK-${suffix}-YEARLY`,
      `BULK-${suffix}-INACTIVE`,
    ];
    await prisma.taskMaster.createMany({
      data: [
        {
          taskCode: taskCodes[0],
          employeeId: activeEmployee.id,
          taskDescription: "Daily recurring task",
          cadence: "DAILY",
          active: false,
          priority: "MEDIUM",
        },
        {
          taskCode: taskCodes[1],
          employeeId: activeEmployee.id,
          taskDescription: "Manual task",
          cadence: "DAILY",
          active: false,
          priority: "MEDIUM",
        },
        {
          taskCode: taskCodes[2],
          employeeId: activeEmployee.id,
          taskDescription: "Yearly task",
          cadence: "YEARLY",
          scheduleDetail: null,
          active: false,
          priority: "MEDIUM",
        },
        {
          taskCode: taskCodes[3],
          employeeId: inactiveEmployee.id,
          taskDescription: "Inactive employee task",
          cadence: "DAILY",
          active: false,
          priority: "MEDIUM",
        },
      ],
    });
    const tasks = await prisma.taskMaster.findMany({
      where: { taskCode: { in: taskCodes } },
      select: { id: true, taskCode: true },
    });
    const dailyTask = tasks.find((task) => task.taskCode === taskCodes[0])!;
    const todayKey = istDateKey();
    const tomorrowKey = dateKey(addDays(dbDate(todayKey), 1));
    const tomorrow = dbDate(tomorrowKey);
    const runId = `run-${suffix}`;
    const oldChecklistCode = `CL-${suffix}-OLD`;
    const ownChecklistCode = `CL-${suffix}-OWN`;
    const oldQueueCode = `Q-${suffix}-OLD`;
    const ownQueueCode = `Q-${suffix}-OWN`;

    try {
      const plan = await loadBulkActivationPlan(prisma, taskCodes);
      expect(plan.activatable).toHaveLength(2);
      expect(plan.skipped.map(({ skipReason }) => skipReason).sort()).toEqual([
        "EMPLOYEE_INACTIVE",
        "MANUAL_TASK",
      ]);
      expect(await prisma.taskMaster.count({ where: { taskCode: { in: taskCodes }, active: true } })).toBe(0);
      expect(await prisma.taskMasterChange.count({ where: { taskMasterId: { in: tasks.map(({ id }) => id) } } })).toBe(0);

      await prisma.dailyChecklistItem.create({
        data: {
          checklistCode: oldChecklistCode,
          date: tomorrow,
          taskMasterId: dailyTask.id,
          employeeName: activeEmployee.name,
          employeePhone: "+919876543210",
          taskDescription: "Daily recurring task",
          supervisorName: "Test Manager",
          escalationThreshold: 2,
          priority: "MEDIUM",
          status: "PENDING",
        },
      });
      await prisma.assignmentQueueItem.create({
        data: {
          queueCode: oldQueueCode,
          date: tomorrow,
          employeeId: activeEmployee.id,
          taskMasterId: dailyTask.id,
          taskDescription: "Daily recurring task",
          priority: "MEDIUM",
          locked: false,
        },
      });

      const runStartedAt = new Date();
      expect(await commitBulkActivation(prisma, plan, "test-actor", todayKey, runId, runStartedAt)).toBe(2);
      const committed = await prisma.taskMaster.findUniqueOrThrow({
        where: { id: dailyTask.id },
        select: { active: true, cadence: true, scheduleDetail: true, scheduleEffectiveFrom: true },
      });
      expect(committed.active).toBe(true);
      expect(committed.cadence).toBe("DAILY");
      expect(committed.scheduleDetail).toBeNull();
      expect(committed.scheduleEffectiveFrom && dateKey(committed.scheduleEffectiveFrom)).toBe(todayKey);
      const yearly = await prisma.taskMaster.findUniqueOrThrow({
        where: { taskCode: taskCodes[2] },
        select: { active: true, cadence: true, scheduleDetail: true, scheduleEffectiveFrom: true },
      });
      expect(yearly).toMatchObject({ active: true, cadence: "DAILY", scheduleDetail: null });
      expect(yearly.scheduleEffectiveFrom && dateKey(yearly.scheduleEffectiveFrom)).toBe(todayKey);
      expect(await prisma.taskMasterChange.count({
        where: { taskMasterId: dailyTask.id, actorUserId: "test-actor", reason: { startsWith: "Activate all inactive tasks" } },
      })).toBe(1);

      const rerunPlan = await loadBulkActivationPlan(prisma, taskCodes);
      expect(rerunPlan.activatable).toHaveLength(0);
      expect(await commitBulkActivation(prisma, rerunPlan, "test-actor", todayKey, `${runId}-rerun`, new Date())).toBe(0);

      const verified = await verifyBulkActivation(prisma, "test-actor", runId);
      expect(verified.taskCount).toBe(2);
      expect(verified.auditCount).toBe(2);

      await prisma.dailyChecklistItem.create({
        data: {
          checklistCode: ownChecklistCode,
          date: tomorrow,
          taskMasterId: dailyTask.id,
          employeeName: activeEmployee.name,
          employeePhone: "+919876543210",
          taskDescription: "Daily recurring task",
          supervisorName: "Test Manager",
          escalationThreshold: 2,
          priority: "MEDIUM",
          status: "PENDING",
        },
      });
      await prisma.assignmentQueueItem.create({
        data: {
          queueCode: ownQueueCode,
          date: tomorrow,
          employeeId: activeEmployee.id,
          taskMasterId: dailyTask.id,
          taskDescription: "Daily recurring task",
          priority: "MEDIUM",
          locked: false,
        },
      });

      expect(await rollbackBulkActivation(prisma, "test-actor", runId, todayKey)).toMatchObject({
        changed: 2,
        removedChecklists: 1,
        removedQueueItems: 1,
      });
      expect(await prisma.dailyChecklistItem.count({ where: { checklistCode: oldChecklistCode } })).toBe(1);
      expect(await prisma.dailyChecklistItem.count({ where: { checklistCode: ownChecklistCode } })).toBe(0);
      expect(await prisma.assignmentQueueItem.count({ where: { queueCode: oldQueueCode } })).toBe(1);
      expect(await prisma.assignmentQueueItem.count({ where: { queueCode: ownQueueCode } })).toBe(0);
      const rolledBack = await prisma.taskMaster.findUniqueOrThrow({
        where: { id: dailyTask.id },
        select: { active: true, cadence: true, scheduleDetail: true },
      });
      expect(rolledBack).toMatchObject({ active: false, cadence: "DAILY", scheduleDetail: null });
      const yearlyRolledBack = await prisma.taskMaster.findUniqueOrThrow({
        where: { taskCode: taskCodes[2] },
        select: { active: true, cadence: true, scheduleDetail: true },
      });
      expect(yearlyRolledBack).toMatchObject({ active: false, cadence: "YEARLY", scheduleDetail: null });
    } finally {
      await prisma.dailyChecklistItem.deleteMany({ where: { checklistCode: { in: [oldChecklistCode, ownChecklistCode] } } });
      await prisma.assignmentQueueItem.deleteMany({ where: { queueCode: { in: [oldQueueCode, ownQueueCode] } } });
      await prisma.taskMasterChange.deleteMany({ where: { taskMasterId: { in: tasks.map(({ id }) => id) } } });
      await prisma.taskMaster.deleteMany({ where: { id: { in: tasks.map(({ id }) => id) } } });
      await prisma.employee.deleteMany({ where: { id: { in: [activeEmployee.id, inactiveEmployee.id] } } });
    }
  });
});
