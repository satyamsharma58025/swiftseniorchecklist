import { describe, expect, it } from "vitest";

import {
  SOW_ACTIVATION_BATCH_4,
  SOW_ACTIVATION_BATCH_4_EXCLUDED_LINES,
  SOW_ACTIVATION_BATCH_4_HELD_LINES,
  validateSowActivationBatch4,
  type SowActivationBatch4Task,
} from "@/lib/sow-activation-batch-4";

function resolvedTasks(): SowActivationBatch4Task[] {
  return SOW_ACTIVATION_BATCH_4.map((task, index) => ({
    ...task,
    employeeId: `employee-${index}`,
    taskCode: `SOW-BATCH-4-${index}`,
    firstDueDate: "2026-12-15",
  }));
}

describe("SOW activation batch 4 validator", () => {
  it("fails while resolver values remain TODO_CONFIRM", () => {
    expect(() => validateSowActivationBatch4(SOW_ACTIVATION_BATCH_4)).toThrow("TODO_CONFIRM");
  });

  it("fails duplicate task codes", () => {
    const tasks = resolvedTasks();
    tasks[1] = { ...tasks[1], taskCode: tasks[0].taskCode };
    expect(() => validateSowActivationBatch4(tasks)).toThrow("unique");
  });

  it("contains only the 22 activation lines and excludes held or AS PER REQ lines", () => {
    expect(SOW_ACTIVATION_BATCH_4).toHaveLength(22);
    expect(SOW_ACTIVATION_BATCH_4_HELD_LINES.map(({ jobDescriptionLine }) => jobDescriptionLine)).toEqual([2, 8]);
    expect(SOW_ACTIVATION_BATCH_4_EXCLUDED_LINES.map(({ jobDescriptionLine }) => jobDescriptionLine)).toEqual([6, 5, 7, 11]);
    for (const task of SOW_ACTIVATION_BATCH_4) {
      expect(SOW_ACTIVATION_BATCH_4_HELD_LINES.some(
        (line) => line.employeeName === task.employeeName && line.jobDescriptionLine === task.jobDescriptionLine,
      )).toBe(false);
      expect(SOW_ACTIVATION_BATCH_4_EXCLUDED_LINES.some(
        (line) => line.employeeName === task.employeeName && line.jobDescriptionLine === task.jobDescriptionLine,
      )).toBe(false);
    }
  });

  it("rejects a held or excluded line if it is accidentally included", () => {
    const tasks = resolvedTasks();
    tasks[0] = { ...tasks[0], jobDescriptionLine: 2 };
    expect(() => validateSowActivationBatch4(tasks)).toThrow("held or excluded");
    tasks[0] = { ...tasks[0], jobDescriptionLine: 6 };
    expect(() => validateSowActivationBatch4(tasks)).toThrow("held or excluded");
  });
});
