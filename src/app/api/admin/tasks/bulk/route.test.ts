import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({}));
const auth = vi.hoisted(() => ({ getServerSession: vi.fn() }));
const service = vi.hoisted(() => ({ bulkEditTasks: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/auth", () => ({ authOptions: {} }));
vi.mock("next-auth/next", () => ({ getServerSession: auth.getServerSession }));
vi.mock("@/lib/services/task-admin-service", () => service);

import { POST } from "./route";

function post(body: unknown) {
  return POST(new Request("http://localhost/api/admin/tasks/bulk", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }));
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.getServerSession.mockResolvedValue({ user: { id: "manager-1", role: "MANAGER" } });
  service.bulkEditTasks.mockResolvedValue({ ok: true, changed: 1 });
});

describe("POST /api/admin/tasks/bulk", () => {
  it("requires a manager session", async () => {
    auth.getServerSession.mockResolvedValueOnce(null);
    expect((await post({
      taskIds: ["task-1"],
      operation: "DEACTIVATE",
      expectedUpdatedAt: { "task-1": "2026-12-14T00:00:00.000Z" },
    })).status).toBe(401);

    auth.getServerSession.mockResolvedValueOnce({ user: { id: "senior-1", role: "SENIOR" } });
    expect((await post({
      taskIds: ["task-1"],
      operation: "DEACTIVATE",
      expectedUpdatedAt: { "task-1": "2026-12-14T00:00:00.000Z" },
    })).status).toBe(403);
    expect(service.bulkEditTasks).not.toHaveBeenCalled();
  });

  it("allows a manager and passes the validated request", async () => {
    const response = await post({
      taskIds: ["task-1"],
      operation: "ACTIVATE",
      expectedUpdatedAt: { "task-1": "2026-12-14T00:00:00.000Z" },
    });
    expect(response.status).toBe(200);
    expect(service.bulkEditTasks).toHaveBeenCalledWith(db, "manager-1", {
      taskIds: ["task-1"],
      operation: "ACTIVATE",
      expectedUpdatedAt: { "task-1": "2026-12-14T00:00:00.000Z" },
    });
  });

  it("returns 409 for updatedAt conflicts", async () => {
    service.bulkEditTasks.mockResolvedValueOnce({ error: "STALE_TASK" });
    expect((await post({
      taskIds: ["task-1"],
      operation: "DEACTIVATE",
      expectedUpdatedAt: { "task-1": "2026-12-14T00:00:00.000Z" },
    })).status).toBe(409);
  });

  it("rejects malformed requests", async () => {
    expect((await post({
      taskIds: [],
      operation: "DEACTIVATE",
      expectedUpdatedAt: {},
    })).status).toBe(400);
    expect(service.bulkEditTasks).not.toHaveBeenCalled();
  });
});
