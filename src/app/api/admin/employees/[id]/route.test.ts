import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  employee: {},
}));
const auth = vi.hoisted(() => ({ getServerSession: vi.fn() }));
const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
const service = vi.hoisted(() => ({ updateEmployee: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/auth", () => ({ authOptions: {} }));
vi.mock("next-auth/next", () => ({ getServerSession: auth.getServerSession }));
vi.mock("next/cache", () => cache);
vi.mock("@/lib/services/employee-service", () => service);

import { PATCH } from "./route";

function patch(active: unknown) {
  return PATCH(
    new Request("http://localhost/api/admin/employees/employee-1", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ active }),
    }),
    { params: Promise.resolve({ id: "employee-1" }) },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.getServerSession.mockResolvedValue({ user: { id: "manager-1", role: "MANAGER" } });
  service.updateEmployee.mockResolvedValue({
    employee: { id: "employee-1", name: "Employee", active: false },
    propagated: 0,
  });
});

describe("PATCH /api/admin/employees/[id]", () => {
  it("requires a manager session", async () => {
    auth.getServerSession.mockResolvedValueOnce(null);
    expect((await patch(false)).status).toBe(401);

    auth.getServerSession.mockResolvedValueOnce({ user: { id: "senior-1", role: "SENIOR" } });
    expect((await patch(false)).status).toBe(403);
    expect(service.updateEmployee).not.toHaveBeenCalled();
  });

  it("archives an employee without deleting their history", async () => {
    const response = await patch(false);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, propagated: 0 });
    expect(service.updateEmployee).toHaveBeenCalledWith(
      db,
      "employee-1",
      "manager-1",
      { active: false },
      undefined,
    );
    expect(cache.revalidatePath).toHaveBeenCalledWith("/admin/tasks");
  });

  it("rejects malformed active values", async () => {
    const response = await patch("false");

    expect(response.status).toBe(400);
    expect(service.updateEmployee).not.toHaveBeenCalled();
  });

  it("reports when the employee no longer exists", async () => {
    service.updateEmployee.mockResolvedValueOnce(null);
    expect((await patch(true)).status).toBe(404);
  });
});
