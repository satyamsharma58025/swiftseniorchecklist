import { describe, expect, it, vi } from "vitest";

import { isChecklistCodeSuffixAvailable, reserveGeneratedTaskCode } from "@/lib/task-codes";
import type { TaskCodeTransaction } from "@/lib/task-codes";

function createTransaction(options: {
  collisions?: Array<Array<{ taskCode: string }>>;
  sequenceValues?: number[];
} = {}) {
  const collisionRows = options.collisions ?? [[]];
  const sequenceValues = options.sequenceValues ?? [1];
  let collisionCall = 0;
  let sequenceCall = 0;
  const tx = {
    $executeRaw: vi.fn(async () => 1),
    $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
      if (!strings.join("").includes('"TaskMaster"')) return [];
      const result = collisionRows[collisionCall] ?? [];
      collisionCall += 1;
      return result;
    }),
    taskCodeSequence: {
      upsert: vi.fn(async () => {
        const nextValue = sequenceValues[sequenceCall] ?? sequenceValues.at(-1) ?? 1;
        sequenceCall += 1;
        return { id: 1, nextValue };
      }),
    },
  };
  return tx as unknown as TaskCodeTransaction;
}

describe("task code generation", () => {
  it("uses the database sequence and checks the checklist suffix before returning a code", async () => {
    const tx = createTransaction();

    await expect(reserveGeneratedTaskCode(tx)).resolves.toBe("TSK-000001");
    expect(tx.taskCodeSequence.upsert).toHaveBeenCalledWith({
      where: { id: 1 },
      update: { nextValue: { increment: 1 } },
      create: { id: 1, nextValue: 1 },
    });
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it("skips a sequence value whose derived checklist suffix already exists", async () => {
    const tx = createTransaction({
      collisions: [[{ taskCode: "legacy-SK000001" }], []],
      sequenceValues: [1, 2],
    });

    await expect(reserveGeneratedTaskCode(tx)).resolves.toBe("TSK-000002");
    expect(tx.taskCodeSequence.upsert).toHaveBeenCalledTimes(2);
  });

  it("reports whether a requested legacy code conflicts with another task suffix", async () => {
    const available = createTransaction({ collisions: [[]] });
    const collision = createTransaction({ collisions: [[{ taskCode: "OLD-SOW-NEW-02" }]] });

    await expect(isChecklistCodeSuffixAvailable(available, "SOW-NEW-02")).resolves.toBe(true);
    await expect(isChecklistCodeSuffixAvailable(collision, "SOW-NEW-02", "SOW-NEW-02")).resolves.toBe(false);
  });
});
