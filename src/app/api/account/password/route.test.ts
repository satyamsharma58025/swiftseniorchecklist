import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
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
  return PATCH(new Request("http://localhost/api/account/password", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }));
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.getServerSession.mockResolvedValue({ user: { id: "user-1", role: "EMPLOYEE" } });
  db.user.findUnique.mockResolvedValue({ passwordHash: "old-hash" });
  db.user.update.mockResolvedValue({});
  bcrypt.compare.mockResolvedValue(true);
  bcrypt.hash.mockResolvedValue("new-hash");
});

describe("PATCH /api/account/password", () => {
  it("changes the password after checking the current password", async () => {
    const response = await patch({ currentPassword: "old-password", newPassword: "new-password" });

    expect(response.status).toBe(200);
    expect(bcrypt.compare).toHaveBeenCalledWith("old-password", "old-hash");
    expect(bcrypt.hash).toHaveBeenCalledWith("new-password", 12);
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { passwordHash: "new-hash", passwordResetRequestedAt: null },
    });
  });

  it("rejects an invalid current password", async () => {
    bcrypt.compare.mockResolvedValueOnce(false);
    expect((await patch({ currentPassword: "wrong", newPassword: "new-password" })).status).toBe(400);
    expect(db.user.update).not.toHaveBeenCalled();
  });
});
