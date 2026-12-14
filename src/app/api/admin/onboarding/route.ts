import { NextResponse } from "next/server";
import * as XLSX from "xlsx";

import { managerAuthorizationError } from "@/lib/admin-api-auth";
import { parseJobDescriptionWorkbook, type JdEmployee } from "@/lib/domain/jd-parser";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit, requestKey } from "@/lib/rate-limit";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_SHEETS = 60;
const MAX_ROWS = 500;
const MAX_COLUMNS = 12;

function normalizeName(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}

function editDistance(left: string, right: string): number {
  const matrix = Array.from({ length: right.length + 1 }, (_, index) => [index]);
  for (let index = 0; index <= left.length; index += 1) matrix[0][index] = index;
  for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
    for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
      matrix[rightIndex][leftIndex] = Math.min(
        matrix[rightIndex - 1][leftIndex] + 1,
        matrix[rightIndex][leftIndex - 1] + 1,
        matrix[rightIndex - 1][leftIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      );
    }
  }
  return matrix[right.length][left.length];
}

function fuzzyMatch(source: string, candidates: Array<{ id: string; name: string }>) {
  const normalizedSource = normalizeName(source);
  const exact = candidates.find((candidate) => normalizeName(candidate.name) === normalizedSource);
  if (exact) return { matchEmployeeId: exact.id, matchStatus: "exact" as const };

  const ranked = candidates
    .map((candidate) => {
      const normalizedCandidate = normalizeName(candidate.name);
      const distance = editDistance(normalizedSource, normalizedCandidate);
      const similarity = 1 - distance / Math.max(normalizedSource.length, normalizedCandidate.length, 1);
      return { ...candidate, similarity };
    })
    .sort((left, right) => right.similarity - left.similarity);
  const best = ranked[0];
  if (best && best.similarity >= 0.68) {
    return { matchEmployeeId: best.id, matchStatus: "fuzzy" as const, matchName: best.name, similarity: best.similarity };
  }
  return { matchStatus: "create" as const };
}

function hasSupportedMagic(buffer: Buffer): boolean {
  const zip = buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b;
  const cfb = buffer.length >= 8 &&
    buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0 &&
    buffer[4] === 0xa1 && buffer[5] === 0xb1 && buffer[6] === 0x1a && buffer[7] === 0xe1;
  return zip || cfb;
}

export async function GET() {
  const authorizationError = await managerAuthorizationError();
  if (authorizationError) return authorizationError;

  const employees = await prisma.employee.findMany({
    where: { active: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({ employees });
}

export async function POST(request: Request) {
  const authorizationError = await managerAuthorizationError();
  if (authorizationError) return authorizationError;
  if (!consumeRateLimit(`onboarding-upload:${requestKey(request)}`, 5, 60_000)) {
    return NextResponse.json({ error: "RATE_LIMITED", message: "Too many uploads. Try again shortly." }, { status: 429 });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "INVALID_FILE", message: "Upload a .xls or .xlsx workbook." }, { status: 400 });
  }
  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "FILE_TOO_LARGE", message: "Workbook exceeds the 5 MB limit." }, { status: 413 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!hasSupportedMagic(buffer)) {
    return NextResponse.json({ error: "INVALID_FILE", message: "Workbook content type is not supported." }, { status: 400 });
  }

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, {
      type: "buffer",
      cellDates: true,
      cellFormula: false,
      cellStyles: false,
      sheetRows: MAX_ROWS + 1,
    });
  } catch {
    return NextResponse.json({ error: "INVALID_FILE", message: "Workbook could not be parsed." }, { status: 400 });
  }

  if (workbook.SheetNames.length > MAX_SHEETS) {
    return NextResponse.json({ error: "TOO_MANY_SHEETS", message: "Workbook exceeds 60 sheets." }, { status: 400 });
  }

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const range = sheet["!ref"] ? XLSX.utils.decode_range(sheet["!ref"]) : null;
    if (range && (range.e.r - range.s.r + 1 > MAX_ROWS || range.e.c - range.s.c + 1 > MAX_COLUMNS)) {
      return NextResponse.json({ error: "WORKBOOK_LIMIT", message: `Sheet "${sheetName}" exceeds row or column limits.` }, { status: 400 });
    }
  }

  let employees: JdEmployee[];
  try {
    employees = parseJobDescriptionWorkbook(workbook);
  } catch (error) {
    return NextResponse.json({
      error: "INVALID_JOB_DESCRIPTION",
      message: error instanceof Error ? error.message : "Invalid job-description workbook.",
    }, { status: 400 });
  }

  const candidates = await prisma.employee.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const matched = employees.map((employee) => ({
    ...employee,
    ...fuzzyMatch(employee.sourceName, candidates),
  }));

  return NextResponse.json({ employees: matched });
}
