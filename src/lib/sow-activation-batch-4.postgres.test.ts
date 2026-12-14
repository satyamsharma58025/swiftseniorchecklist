import { randomUUID } from "node:crypto";

import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { addDays, dateKey, dbDate, istDateKey } from "@/lib/dates";
import {
  activateSowBatch4Tasks,
  SOW_ACTIVATION_BATCH_4,
  type SowActivationBatch4Snapshot,
} from "@/lib/sow-activation-batch-4";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const postgresIntegration = describe.skipIf(!testDatabaseUrl);

postgresIntegration("SOW activation batch 4 against real PostgreSQL", () => {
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

  it("dry-runs, commits once, is idempotent, and writes audits", async () => {
    const suffix = randomUUID().replace(/-/g, "").slice(0, 10);
    const employeeNames = ["Sonu Nishad", "Om Kumar Choudhury", "Deb Kumar Nag"];
    const employees = await prisma.employee.createManyAndReturn({
      data: employeeNames.map((name, index) => ({
        name: `${name} ${suffix}-${index}`,
        designation: "Test",
        department: "Test",
        active: true,
      })),
      select: { id: true, name: true },
    });
    const expected = SOW_ACTIVATION_BATCH_4.map((task, index) => ({
      ...task,
      employeeId: employees[index < 5 ? 0 : index < 13 ? 1 : 2].id,
      taskCode: `SOW-BATCH-4-${suffix}-${index}`,
      firstDueDate: "2026-12-15",
    }));
    await prisma.taskMaster.createMany({
      data: expected.map((task) => ({
        taskCode: task.taskCode,
        employeeId: task.employeeId,
        taskDescription: `Batch 4 test ${task.jobDescriptionLine}`,
        cadence: "DAILY",
        active: false,
        priority: "MEDIUM",
      })),
    });

    const taskIds = await prisma.taskMaster.findMany({
      where: { taskCode: { in: expected.map(({ taskCode }) => taskCode) } },
      select: { id: true, taskCode: true, employeeId: true, active: true, scheduleEffectiveFrom: true, updatedAt: true },
    });
    const snapshots: SowActivationBatch4Snapshot[] = expected.map((task) => {
      const live = taskIds.find((row) => row.taskCode === task.taskCode)!;
      return { ...task, ...live };
    });
    const tomorrowKey = dateKey(addDays(dbDate(istDateKey()), 1));

    try {
      expect(await activateSowBatch4Tasks(prisma, snapshots, "test-actor", tomorrowKey, true)).toBe(0);
      expect(await prisma.taskMaster.count({ where: { taskCode: { in: expected.map(({ taskCode }) => taskCode) }, active: true } })).toBe(0);
      expect(await prisma.taskMasterChange.count({ where: { taskMasterId: { in: snapshots.map(({ id }) => id) } } })).toBe(0);

      expect(await activateSowBatch4Tasks(prisma, snapshots, "test-actor", tomorrowKey, false)).toBe(22);
      const committed = await prisma.taskMaster.findMany({
        where: { taskCode: { in: expected.map(({ taskCode }) => taskCode) } },
        select: { id: true, taskCode: true, employeeId: true, active: true, scheduleDetail: true, scheduleEffectiveFrom: true, updatedAt: true },
      });
      expect(committed).toHaveLength(22);
      expect(committed.every((task) => task.active)).toBe(true);
      expect(committed.every((task) => task.scheduleEffectiveFrom && dateKey(task.scheduleEffectiveFrom) === tomorrowKey)).toBe(true);
      expect(await prisma.taskMasterChange.count({
        where: { taskMasterId: { in: committed.map(({ id }) => id) }, actorUserId: "test-actor", reason: "SOW batch 4" },
      })).toBe(22);

      const rerunSnapshots = expected.map((task) => {
        const live = committed.find((row) => row.taskCode === task.taskCode)!;
        return { ...task, ...live };
      });
      expect(await activateSowBatch4Tasks(prisma, rerunSnapshots, "test-actor", tomorrowKey, false)).toBe(0);
    } finally {
      const ids = taskIds.map(({ id }) => id);
      await prisma.taskMasterChange.deleteMany({ where: { taskMasterId: { in: ids } } });
      await prisma.taskMaster.deleteMany({ where: { id: { in: ids } } });
      await prisma.employee.deleteMany({ where: { id: { in: employees.map(({ id }) => id) } } });
    }
  });
});
