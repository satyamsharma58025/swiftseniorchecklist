import * as XLSX from "xlsx";

export type JdCadence = "DAILY" | "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY" | "AS_REQUIRED" | "CONFIRM";

export type JdTask = {
  lineNumber: number;
  description: string;
  cadence: JdCadence;
  frequencyText: string;
  scheduleDetail: string | null;
};

export type JdEmployee = {
  sheetName: string;
  sourceName: string;
  nameCell: string;
  tasks: JdTask[];
  phone?: string;
  matchEmployeeId?: string;
  matchStatus?: "exact" | "fuzzy" | "create";
  confirmMatch?: boolean;
};

function normalized(value: unknown): string {
  const text = String(value ?? "").trim();
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

function normalizedToken(value: unknown): string {
  return normalized(value).toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}

function cadenceFrom(raw: unknown, description: string): { cadence: JdCadence; frequencyText: string; scheduleDetail: string | null } {
  const frequencyText = normalized(raw);
  const token = normalizedToken(raw);
  if (token === "DAILY" || token === "DEILY") return { cadence: "DAILY", frequencyText, scheduleDetail: null };
  if (token === "WEEKLY") return { cadence: "WEEKLY", frequencyText, scheduleDetail: "TODO_CONFIRM" };
  if (token === "MONTHLY") return { cadence: "MONTHLY", frequencyText, scheduleDetail: "TODO_CONFIRM" };
  if (token === "QUARTERLY") return { cadence: "QUARTERLY", frequencyText, scheduleDetail: "TODO_CONFIRM" };
  if (token === "YEARLY") return { cadence: "YEARLY", frequencyText, scheduleDetail: "TODO_CONFIRM" };
  if (["AS PER REQ", "AS REQUIRED", "ON DEMAND", "IF REQUIRED"].includes(token)) {
    return { cadence: "AS_REQUIRED", frequencyText, scheduleDetail: null };
  }

  const descriptionToken = normalizedToken(description);
  if (descriptionToken.includes("DAILY")) return { cadence: "DAILY", frequencyText, scheduleDetail: null };
  if (descriptionToken.includes("WEEKLY")) return { cadence: "WEEKLY", frequencyText, scheduleDetail: "TODO_CONFIRM" };
  if (descriptionToken.includes("MONTHLY")) return { cadence: "MONTHLY", frequencyText, scheduleDetail: "TODO_CONFIRM" };
  return { cadence: "CONFIRM", frequencyText, scheduleDetail: null };
}

export function parseJobDescriptionWorkbook(workbook: XLSX.WorkBook): JdEmployee[] {
  return workbook.SheetNames.map((sheetName) => {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
      header: 1,
      defval: "",
      raw: false,
      blankrows: false,
    });

    const nameRow = rows.find((row) => /^Employee Name\s*:/i.test(normalized(row[0])));
    const nameCell = normalized(nameRow?.[0]);
    const sourceName = nameCell.replace(/^Employee Name\s*:\s*/i, "").trim();
    if (!sourceName) {
      throw new Error(`Sheet "${sheetName}" is missing "Employee Name : <name>".`);
    }

    const tasks = rows
      .filter((row) => /^\d+$/.test(normalized(row[0])))
      .map((row) => {
        const lineNumber = Number.parseInt(normalized(row[0]), 10);
        const description = normalized(row[1]);
        if (!description) return null;
        const primary = normalized(row[2]);
        const secondary = normalized(row[3]);
        const primaryParsed = cadenceFrom(primary, description);
        const secondaryParsed = cadenceFrom(secondary, description);
        const parsed = primaryParsed.cadence === "AS_REQUIRED" && secondaryParsed.cadence !== "AS_REQUIRED" && secondaryParsed.cadence !== "CONFIRM"
          ? secondaryParsed
          : primaryParsed;
        return {
          lineNumber,
          description,
          ...parsed,
        } satisfies JdTask;
      })
      .filter((task): task is JdTask => task !== null);

    return { sheetName, sourceName, nameCell, tasks };
  });
}
