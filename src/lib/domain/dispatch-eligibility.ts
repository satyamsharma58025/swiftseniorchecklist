import { toWhatsAppNumber } from "@/lib/business-logic";
import { cadenceMatches } from "@/lib/cadence";
import { isBeforeScheduleEffective } from "@/lib/task-schedule";

export type DispatchEligibilityTask = {
  id: string;
  active: boolean;
  cadence: "DAILY" | "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";
  scheduleDetail: string | null;
  startDate: string | null;
  endDate: string | null;
  scheduleEffectiveFrom: string | null;
  pauses?: Array<{ startDate: string; endDate: string }>;
};

export type DispatchEligibilityInput = {
  employeeActive: boolean;
  phone: string | null;
  tasks: DispatchEligibilityTask[];
  targetDate: string;
  holidayKeys?: string[];
  whatsappConfigured: boolean;
  dispatchClaimExists: boolean;
};

export type DispatchEligibilityResult = {
  ready: boolean;
  reason: "READY" | "EMPLOYEE_INACTIVE" | "NO_DUE_TASK" | "PHONE_MISSING" | "WHATSAPP_ENV_MISSING" | "DISPATCH_CLAIM_EXISTS";
  dueTaskCount: number;
};

function taskIsDue(task: DispatchEligibilityTask, targetDate: string, holidayKeys: Set<string>): boolean {
  if (!task.active) return false;
  if (isBeforeScheduleEffective(task.scheduleEffectiveFrom, targetDate)) return false;
  if (task.startDate && targetDate < task.startDate) return false;
  if (task.endDate && targetDate > task.endDate) return false;
  if (task.pauses?.some((pause) => targetDate >= pause.startDate && targetDate <= pause.endDate)) return false;
  if (task.cadence === "DAILY" && holidayKeys.has(targetDate)) return false;
  return cadenceMatches({ cadence: task.cadence, scheduleDetail: task.scheduleDetail }, targetDate).matches;
}

export function evaluateDispatchEligibility(input: DispatchEligibilityInput): DispatchEligibilityResult {
  const holidayKeys = new Set(input.holidayKeys ?? []);
  const dueTaskCount = input.tasks.filter((task) => taskIsDue(task, input.targetDate, holidayKeys)).length;

  if (!input.employeeActive) return { ready: false, reason: "EMPLOYEE_INACTIVE", dueTaskCount };
  if (dueTaskCount === 0) return { ready: false, reason: "NO_DUE_TASK", dueTaskCount };
  if (!toWhatsAppNumber(input.phone)) return { ready: false, reason: "PHONE_MISSING", dueTaskCount };
  if (!input.whatsappConfigured) return { ready: false, reason: "WHATSAPP_ENV_MISSING", dueTaskCount };
  if (input.dispatchClaimExists) return { ready: false, reason: "DISPATCH_CLAIM_EXISTS", dueTaskCount };
  return { ready: true, reason: "READY", dueTaskCount };
}
