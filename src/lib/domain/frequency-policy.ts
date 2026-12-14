import type { Cadence } from "@/lib/cadence";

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

export function applyFrequencyPolicy(input: FrequencyPolicyInput): FrequencyPolicyResult {
  void input;
  return {
    cadence: "DAILY",
    scheduleDetail: null,
    defaulted: true,
    note: "defaulted to DAILY",
  };
}
