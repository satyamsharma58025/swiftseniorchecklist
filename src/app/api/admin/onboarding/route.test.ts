import { beforeEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";

const auth = vi.hoisted(() => ({ managerAuthorizationError: vi.fn() }));
const db = vi.hoisted(() => ({ employee: { findMany: vi.fn() } }));

vi.mock("@/lib/admin-api-auth", () => auth);
vi.mock("@/lib/prisma", () => ({ prisma: db }));

import { GET, POST } from "./route";

function request(file: File) {
  const form = new FormData();
  form.set("file", file);
  return POST(new Request("http://localhost/api/admin/onboarding", { method: "POST", body: form }));
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.managerAuthorizationError.mockResolvedValue(null);
  db.employee.findMany.mockResolvedValue([]);
});

describe("POST /api/admin/onboarding", () => {
  it("rejects oversized uploads before parsing", async () => {
    const file = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "large.xlsx");
    const response = await request(file);
    expect(response.status).toBe(413);
  });

  it("rejects workbooks with more than 60 sheets", async () => {
    const workbook = XLSX.utils.book_new();
    for (let index = 0; index < 61; index += 1) {
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["Employee Name : Test"]]), `Sheet ${index}`);
    }
    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
    const response = await request(new File([buffer], "many.xlsx"));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "TOO_MANY_SHEETS" });
  });

  it("neutralizes formula-injection strings", async () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
      ["Employee Name : Test"],
      ["SL. NO.", "DESCRIPTION", "FREQUENCY"],
      [1, "=1+1", "DAILY"],
    ]), "Test");
    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
    const response = await request(new File([buffer], "formula.xlsx"));
    expect(response.status).toBe(200);
    expect((await response.json()).employees[0].tasks[0].description).toBe("'=1+1");
  });
});

describe("GET /api/admin/onboarding", () => {
  it("returns active employees for manual onboarding", async () => {
    db.employee.findMany.mockResolvedValue([{ id: "employee-1", name: "Test Employee" }]);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      employees: [{ id: "employee-1", name: "Test Employee" }],
    });
    expect(db.employee.findMany).toHaveBeenCalledWith({
      where: { active: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
  });
});
