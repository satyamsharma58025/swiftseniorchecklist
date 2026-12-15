import type { Prisma, PrismaClient } from "@prisma/client";

import { normalizeIndianPhone } from "@/lib/domain/phone";
import { dbDate, istDateKey } from "@/lib/dates";
import { logServiceCall } from "@/lib/structured-logging";

export type EmployeeMutation = {
  name?: string;
  phone?: string | null;
  department?: string;
  designation?: string;
  supervisorId?: string | null;
  plantHeadId?: string | null;
  active?: boolean;
};

export type BulkDesignationUpdate = {
  id: string;
  designation: string;
};

type EmployeeDatabase = Pick<PrismaClient, "$transaction" | "employee" | "taskMaster" | "dailyChecklistItem" | "employeeChange">;

class StaleEmployeeError extends Error {}

function normalizePhone(phone: string | null | undefined): string | null {
  const value = String(phone ?? "").trim();
  return value ? normalizeIndianPhone(value) : null;
}

function changesFrom(before: Record<string, unknown>, after: Record<string, unknown>): Record<string, { from: unknown; to: unknown }> {
  return Object.fromEntries(
    Object.keys(after)
      .filter((key) => before[key] !== after[key])
      .map((key) => [key, { from: before[key], to: after[key] }]),
  );
}

export async function updateEmployee(
  database: EmployeeDatabase,
  id: string,
  actorUserId: string,
  mutation: EmployeeMutation,
  reason = "Employee update",
) {
  const started = Date.now();
  try {
  const existing = await database.employee.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      phone: true,
      department: true,
      designation: true,
      supervisorId: true,
      plantHeadId: true,
      active: true,
    },
  });
  if (!existing) return null;

  const normalized = {
    name: mutation.name?.trim() || existing.name,
    phone: mutation.phone === undefined ? existing.phone : normalizePhone(mutation.phone),
    department: mutation.department?.trim() || existing.department,
    designation: mutation.designation?.trim() || existing.designation,
    supervisorId: mutation.supervisorId === undefined ? existing.supervisorId : mutation.supervisorId,
    plantHeadId: mutation.plantHeadId === undefined ? existing.plantHeadId : mutation.plantHeadId,
    active: mutation.active ?? existing.active,
  };
  const changes = changesFrom(existing, normalized);
  if (Object.keys(changes).length === 0) {
    logServiceCall({ service: "employee.update", actorUserId, entityIds: [id], durationMs: Date.now() - started, outcome: "success", counts: { updated: 0 } });
    return { employee: existing, propagated: 0 };
  }

  return database.$transaction(async (tx) => {
    const updated = await tx.employee.update({
      where: { id },
      data: normalized,
      select: {
        id: true,
        name: true,
        phone: true,
        department: true,
        designation: true,
        supervisorId: true,
        plantHeadId: true,
        active: true,
      },
    });

    let propagated = 0;
    if (changes.phone) {
      const tasks = await tx.taskMaster.findMany({ where: { employeeId: id }, select: { id: true } });
      if (tasks.length) {
        const result = await tx.dailyChecklistItem.updateMany({
          where: {
            taskMasterId: { in: tasks.map((task) => task.id) },
            date: { gte: dbDate(istDateKey()) },
            status: "PENDING",
          },
          data: { employeePhone: normalized.phone },
        });
        propagated = result.count;
      }

    }

    await tx.employeeChange.create({
      data: {
        employeeId: id,
        actorUserId,
        changes: changes as Prisma.InputJsonValue,
        reason,
      },
    });

    logServiceCall({ service: "employee.update", actorUserId, entityIds: [id], durationMs: Date.now() - started, outcome: "success", counts: { updated: 1 } });
    return { employee: updated, propagated };
  });
  } catch (error) {
    logServiceCall({ service: "employee.update", actorUserId, entityIds: [id], durationMs: Date.now() - started, outcome: "failed", errorCode: error instanceof Error ? error.message : "UNKNOWN" });
    throw error;
  }
}

export async function createEmployee(
  database: EmployeeDatabase,
  actorUserId: string,
  input: Required<Pick<EmployeeMutation, "name" | "department" | "designation">> & EmployeeMutation,
) {
  const started = Date.now();
  try {
  const normalizedName = input.name.trim();
  const duplicate = await database.employee.findFirst({
    where: { name: { equals: normalizedName, mode: "insensitive" } },
    select: { id: true },
  });
  if (duplicate) {
    throw new Error("EMPLOYEE_NAME_EXISTS");
  }

  const created = await database.employee.create({
    data: {
      name: normalizedName,
      phone: normalizePhone(input.phone),
      department: input.department.trim(),
      designation: input.designation.trim(),
      supervisorId: input.supervisorId ?? null,
      plantHeadId: input.plantHeadId ?? null,
      active: input.active ?? true,
    },
    select: {
      id: true,
      name: true,
      phone: true,
      department: true,
      designation: true,
      supervisorId: true,
      plantHeadId: true,
      active: true,
    },
  });

  await database.employeeChange.create({
    data: {
      employeeId: created.id,
      actorUserId,
      changes: { created: { from: null, to: created } } as Prisma.InputJsonValue,
      reason: "Employee created",
    },
  });

    logServiceCall({ service: "employee.create", actorUserId, entityIds: [created.id], durationMs: Date.now() - started, outcome: "success", counts: { created: 1 } });
    return created;
  } catch (error) {
    logServiceCall({ service: "employee.create", actorUserId, durationMs: Date.now() - started, outcome: "failed", errorCode: error instanceof Error ? error.message : "UNKNOWN" });
    throw error;
  }
}

export async function bulkUpdateEmployeeDesignations(
  database: EmployeeDatabase,
  actorUserId: string,
  updates: BulkDesignationUpdate[],
) {
  const uniqueIds = [...new Set(updates.map((update) => update.id))];
  if (!uniqueIds.length) return { error: "NO_UPDATES" as const };
  if (uniqueIds.length !== updates.length) return { error: "DUPLICATE_EMPLOYEE" as const };

  const existing = await database.employee.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true, designation: true },
  });
  if (existing.length !== uniqueIds.length) return { error: "EMPLOYEE_NOT_FOUND" as const };

  const existingById = new Map(existing.map((employee) => [employee.id, employee]));
  const changed = updates.flatMap((update) => {
    const before = existingById.get(update.id);
    if (!before || before.designation === update.designation) return [];
    return [{ id: update.id, before: before.designation, after: update.designation }];
  });

  if (!changed.length) return { ok: true as const, updated: 0 };

  try {
    await database.$transaction(async (tx) => {
      for (const update of changed) {
        const result = await tx.employee.updateMany({
          where: { id: update.id, designation: update.before },
          data: { designation: update.after },
        });
        if (result.count !== 1) throw new StaleEmployeeError();
        await tx.employeeChange.create({
          data: {
            employeeId: update.id,
            actorUserId,
            changes: { designation: { from: update.before, to: update.after } } as Prisma.InputJsonValue,
            reason: "Bulk designation update",
          },
        });
      }
    });
  } catch (error) {
    if (error instanceof StaleEmployeeError) return { error: "STALE_EMPLOYEE" as const };
    throw error;
  }

  return { ok: true as const, updated: changed.length };
}
