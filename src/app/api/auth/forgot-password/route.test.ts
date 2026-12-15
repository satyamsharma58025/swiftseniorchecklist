import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  user: {
    updateMany: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: db }));

import { POST } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
  db.user.updateMany.mockResolvedValue({ count: 1 });
});

describe("POST /api/auth/forgot-password", () => {
  it("records a reset request without revealing account existence", async () => {
    const response = await POST(new Request("http://localhost/api/auth/forgot-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ loginId: "rahul.k" }),
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true });
    expect(db.user.updateMany).toHaveBeenCalledWith({
      where: { email: "rahul.k@swiftstrips.local" },
      data: { passwordResetRequestedAt: expect.any(Date) },
    });
  });

  it("rejects malformed user ids", async () => {
    expect((await POST(new Request("http://localhost/api/auth/forgot-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ loginId: "!" }),
    }))).status).toBe(400);
    expect(db.user.updateMany).not.toHaveBeenCalled();
  });
});
