import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";

import { parseJobDescriptionWorkbook } from "@/lib/domain/jd-parser";

describe("job-description parser", () => {
  it("handles typo, second-frequency, and missing cadence cells", () => {
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ["JOB DESCRIPTION"],
      ["Employee Name : Test Person"],
      ["SL. NO.", "DESCRIPTION", "FREQUENCY"],
      [1, "Daily test", "DEILY"],
      [2, "Weekly test", "AS PER REQ.", "WEEKLY"],
      [3, "Unknown test", ""],
    ]);
    XLSX.utils.book_append_sheet(workbook, sheet, "Test");

    const [employee] = parseJobDescriptionWorkbook(workbook);
    expect(employee.sourceName).toBe("Test Person");
    expect(employee.tasks.map(({ cadence }) => cadence)).toEqual(["DAILY", "WEEKLY", "CONFIRM"]);
  });
});
