import { evaluateDispatchEligibility, type DispatchEligibilityResult } from "@/lib/domain/dispatch-eligibility";
import { dateKey, dbDate } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

export type ReadinessRow = DispatchEligibilityResult & {
  employeeId: string;
  employeeName: string;
  phone: string | null;
  fixHref: string;
};

export async function loadReadinessRows(targetDate: string): Promise<ReadinessRow[]> {
  const target = dbDate(targetDate);
  const [employees, tasks, pauses, holidays, claims] = await Promise.all([
    prisma.employee.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, phone: true, active: true },
    }),
    prisma.taskMaster.findMany({
      where: { active: true, employee: { active: true } },
      select: {
        id: true,
        employeeId: true,
        active: true,
        cadence: true,
        scheduleDetail: true,
        startDate: true,
        endDate: true,
        scheduleEffectiveFrom: true,
      },
    }),
    prisma.taskPause.findMany({
      where: { startDate: { lte: target }, endDate: { gte: target } },
      select: { taskMasterId: true, startDate: true, endDate: true },
    }),
    prisma.holiday.findMany({
      where: { date: target },
      select: { date: true },
    }),
    prisma.dispatchLog.findMany({
      where: { date: target, slot: "MORNING" },
      select: { employeeId: true },
    }),
  ]);

  const tasksByEmployee = new Map<string, typeof tasks>();
  for (const task of tasks) {
    const current = tasksByEmployee.get(task.employeeId) ?? [];
    current.push(task);
    tasksByEmployee.set(task.employeeId, current);
  }
  const pausesByTask = new Map<string, Array<{ startDate: string; endDate: string }>>();
  for (const pause of pauses) {
    const current = pausesByTask.get(pause.taskMasterId) ?? [];
    current.push({ startDate: dateKey(pause.startDate), endDate: dateKey(pause.endDate) });
    pausesByTask.set(pause.taskMasterId, current);
  }
  const claimed = new Set(claims.map((claim) => claim.employeeId));
  const holidayKeys = holidays.map((holiday) => dateKey(holiday.date));
  const whatsappConfigured = Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN);

  return employees.map((employee) => {
    const result = evaluateDispatchEligibility({
      employeeActive: employee.active,
      phone: employee.phone,
      tasks: (tasksByEmployee.get(employee.id) ?? []).map((task) => ({
        id: task.id,
        active: task.active,
        cadence: task.cadence,
        scheduleDetail: task.scheduleDetail,
        startDate: task.startDate ? dateKey(task.startDate) : null,
        endDate: task.endDate ? dateKey(task.endDate) : null,
        scheduleEffectiveFrom: task.scheduleEffectiveFrom ? dateKey(task.scheduleEffectiveFrom) : null,
        pauses: pausesByTask.get(task.id),
      })),
      targetDate,
      holidayKeys,
      whatsappConfigured,
      dispatchClaimExists: claimed.has(employee.id),
    });
    return {
      ...result,
      employeeId: employee.id,
      employeeName: employee.name,
      phone: employee.phone,
      fixHref: result.reason === "PHONE_MISSING"
        ? `/admin/employees/${employee.id}`
        : result.reason === "NO_DUE_TASK"
          ? "/admin/tasks"
          : "/admin/readiness",
    };
  });
}
