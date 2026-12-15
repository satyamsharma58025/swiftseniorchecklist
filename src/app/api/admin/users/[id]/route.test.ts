import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
  },
}));
const auth = vi.hoisted(() => ({ getServerSession: vi.fn() }));
const bcrypt = vi.hoisted(() => ({ hash: vi.fn(), compare: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/auth", () => ({ authOptions: {} }));
vi.mock("next-auth/next", () => ({ getServerSession: auth.getServerSession }));
vi.mock("bcryptjs", () => ({ default: bcrypt }));

import { PATCH } from "./route";

function patch(body: unknown) {
  return PATCH(
    new Request("http://localhost/api/admin/users/user-1", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: "user-1" }) },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.getServerSession.mockResolvedValue({ user: { id: "manager-1", role: "MANAGER" } });
  db.user.findUnique.mockResolvedValue({ id: "user-1", email: "old@swiftstrips.local" });
  db.user.findFirst.mockResolvedValue(null);
  db.user.update.mockResolvedValue({
    id: "user-1",
    name: "New Name",
    email: "new@swiftstrips.local",
    role: "SENIOR",
    phone: null,
    passwordResetRequestedAt: null,
  });
  bcrypt.hash.mockResolvedValue("hashed-password");
});

describe("PATCH /api/admin/users/[id]", () => {
  it("requires manager authorization", async () => {
    auth.getServerSession.mockResolvedValueOnce({ user: { id: "senior-1", role: "SENIOR" } });
    expect((await patch({ name: "New Name", loginId: "new", role: "SENIOR" })).status).toBe(403);
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("updates profile, authorization, and password reset", async () => {
    const response = await patch({
      name: "New Name",
      loginId: "new",
      role: "SENIOR",
      phone: "",
      password: "new-password",
    });

    expect(response.status).toBe(200);
    expect(bcrypt.hash).toHaveBeenCalledWith("new-password", 12);
    expect(db.user.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "user-1" },
      data: expect.objectContaining({
        name: "New Name",
        email: "new@swiftstrips.local",
        role: "SENIOR",
        passwordHash: "hashed-password",
        passwordResetRequestedAt: null,
      }),
    }));
  });

  it("rejects a taken user id", async () => {
    db.user.findFirst.mockResolvedValueOnce({ id: "user-2" });
    expect((await patch({ name: "New Name", loginId: "taken", role: "SENIOR" })).status).toBe(409);
    expect(db.user.update).not.toHaveBeenCalled();
  });
});
