import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({}));
const auth = vi.hoisted(() => ({ managerAuthorizationError: vi.fn() }));
const session = vi.hoisted(() => ({ getServerSession: vi.fn() }));
const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
const service = vi.hoisted(() => ({ createEmployee: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/admin-api-auth", () => auth);
vi.mock("@/auth", () => ({ authOptions: {} }));
vi.mock("next-auth/next", () => ({ getServerSession: session.getServerSession }));
vi.mock("next/cache", () => cache);
vi.mock("@/lib/services/employee-service", () => service);

import { POST } from "./route";

function post(body: unknown = {
  name: "New Employee",
  department: "Operations",
  designation: "Employee",
}) {
  return POST(new Request("http://localhost/api/admin/employees", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }));
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.managerAuthorizationError.mockResolvedValue(null);
  session.getServerSession.mockResolvedValue({ user: { id: "manager-1" } });
  service.createEmployee.mockResolvedValue({
    id: "employee-1",
    name: "New Employee",
    active: true,
  });
});

describe("POST /api/admin/employees", () => {
  it("invalidates the task page after creating an employee", async () => {
    const response = await post();

    expect(response.status).toBe(201);
    expect(cache.revalidatePath).toHaveBeenCalledWith("/admin/tasks");
  });

  it("does not invalidate the task page when employee details are invalid", async () => {
    const response = await post({ name: "", department: "Operations", designation: "Employee" });

    expect(response.status).toBe(400);
    expect(service.createEmployee).not.toHaveBeenCalled();
    expect(cache.revalidatePath).not.toHaveBeenCalled();
  });
});
