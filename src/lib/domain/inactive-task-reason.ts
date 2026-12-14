import { validateScheduleDetail, type Cadence } from "@/lib/cadence";

export type InactiveTaskReason =
  | "EMPLOYEE_INACTIVE"
  | "NO_SCHEDULE_DETAIL"
  | "AS_PER_REQ_OR_BLANK"
  | "PAUSED"
  | "OTHER";

export function deriveInactiveTaskReason(input: {
  employeeActive: boolean;
  cadence: string | null | undefined;
  scheduleDetail: string | null | undefined;
  description: string;
  hasPause: boolean;
}): InactiveTaskReason {
  if (!input.employeeActive) return "EMPLOYEE_INACTIVE";
  const cadence = input.cadence?.trim().toUpperCase() ?? "";
  if (["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"].includes(cadence) &&
    !validateScheduleDetail(cadence as Cadence, input.scheduleDetail).valid) {
    return "NO_SCHEDULE_DETAIL";
  }
  if (!cadence || cadence === "AS_PER_REQ" || input.description.toLowerCase().includes("as per req")) {
    return "AS_PER_REQ_OR_BLANK";
  }
  if (input.hasPause) return "PAUSED";
  return "OTHER";
}
