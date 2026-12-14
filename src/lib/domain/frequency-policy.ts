import { validateScheduleDetail, type Cadence } from "@/lib/cadence";

export type FrequencyPolicyResult = {
  cadence: Cadence | "NEEDS_DATE";
  scheduleDetail: string | null;
  defaulted: boolean;
  note: string;
};

type FrequencyPolicyInput = {
  employeeName: string;
  description: string;
  statedCadence: string | null | undefined;
  statedScheduleDetail: string | null | undefined;
};

function normalized(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function validCadence(value: string | null | undefined): value is Cadence {
  return value === "DAILY" ||
    value === "WEEKLY" ||
    value === "MONTHLY" ||
    value === "QUARTERLY" ||
    value === "YEARLY";
}

export function applyFrequencyPolicy(input: FrequencyPolicyInput): FrequencyPolicyResult {
  const statedCadence = input.statedCadence?.trim().toUpperCase() ?? "";
  const statedDetail = input.statedScheduleDetail?.trim() || null;
  if (validCadence(statedCadence) &&
    validateScheduleDetail(statedCadence, statedDetail).valid) {
    return {
      cadence: statedCadence,
      scheduleDetail: statedDetail,
      defaulted: false,
      note: "stated schedule retained",
    };
  }

  if (statedCadence === "WEEKLY") {
    return { cadence: "WEEKLY", scheduleDetail: "Monday", defaulted: true, note: "defaulted to WEEKLY/Monday" };
  }
  if (statedCadence === "MONTHLY" || statedCadence === "QUARTERLY") {
    return {
      cadence: statedCadence,
      scheduleDetail: "1",
      defaulted: true,
      note: `defaulted to ${statedCadence}/1`,
    };
  }
  if (statedCadence === "YEARLY") {
    return { cadence: "NEEDS_DATE", scheduleDetail: null, defaulted: false, note: "NEEDS_DATE" };
  }

  const employee = normalized(input.employeeName);
  const description = normalized(input.description);
  if (employee === "sonu nishad" && description.includes("check first aid availability")) {
    return { cadence: "WEEKLY", scheduleDetail: "Monday", defaulted: true, note: "Sonu override: WEEKLY/Monday" };
  }
  if (employee === "sonu nishad" && description.includes("arrange out side manpower if required")) {
    return { cadence: "DAILY", scheduleDetail: null, defaulted: true, note: "Sonu override: DAILY" };
  }
  if (employee === "sonu nishad" && description.includes("take injured worker to doctor")) {
    return { cadence: "WEEKLY", scheduleDetail: "Saturday", defaulted: true, note: "Sonu override: WEEKLY/Saturday" };
  }

  return {
    cadence: "WEEKLY",
    scheduleDetail: "Saturday",
    defaulted: true,
    note: "defaulted to WEEKLY/Saturday",
  };
}
