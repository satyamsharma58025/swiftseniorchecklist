import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({}));
const auth = vi.hoisted(() => ({
  managerAuthorizationError: vi.fn(),
  getServerSession: vi.fn(),
}));
const service = vi.hoisted(() => ({ bulkUpdateEmployeeDesignations: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/admin-api-auth", () => ({
  managerAuthorizationError: auth.managerAuthorizationError,
}));
vi.mock("next-auth/next", () => ({ getServerSession: auth.getServerSession }));
vi.mock("@/lib/services/employee-service", () => service);

import { PATCH } from "./route";

function patch(updates: unknown) {
  return PATCH(new Request("http://localhost/api/admin/employees/bulk-designations", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ updates }),
  }));
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.managerAuthorizationError.mockResolvedValue(null);
  auth.getServerSession.mockResolvedValue({ user: { id: "manager-1", role: "MANAGER" } });
  service.bulkUpdateEmployeeDesignations.mockResolvedValue({ ok: true, updated: 2 });
});

describe("PATCH /api/admin/employees/bulk-designations", () => {
  it("requires manager authorization", async () => {
    auth.managerAuthorizationError.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "FORBIDDEN" }), { status: 403 }),
    );

    expect((await patch([{ id: "employee-1", designation: "Supervisor" }])).status).toBe(403);
    expect(service.bulkUpdateEmployeeDesignations).not.toHaveBeenCalled();
  });

  it("updates all validated employee designations", async () => {
    const updates = [
      { id: "employee-1", designation: "Supervisor" },
      { id: "employee-2", designation: "Plant Head" },
    ];
    const response = await patch(updates);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, updated: 2 });
    expect(service.bulkUpdateEmployeeDesignations).toHaveBeenCalledWith(db, "manager-1", updates);
  });

  it("rejects duplicate employee updates", async () => {
    const response = await patch([
      { id: "employee-1", designation: "Supervisor" },
      { id: "employee-1", designation: "Plant Head" },
    ]);

    expect(response.status).toBe(400);
    expect(service.bulkUpdateEmployeeDesignations).not.toHaveBeenCalled();
  });
});
