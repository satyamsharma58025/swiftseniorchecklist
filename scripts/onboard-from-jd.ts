#!/usr/bin/env tsx

import { DateTime } from "luxon";
import * as XLSX from "xlsx";

import { parseJobDescriptionWorkbook } from "@/lib/domain/jd-parser";
import { addDays, istDateKey } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { runOnboarding } from "@/lib/services/onboarding-service";

const EXPECTED_HOST = "aws-0-ap-northeast-1.pooler.supabase.com";

function directUrl(): string {
  const configured = process.env.DIRECT_URL;
  if (configured) return configured;
  throw new Error("DIRECT_URL is required for a commit.");
}

function printTarget(urlValue: string): void {
  const url = new URL(urlValue);
  const database = url.pathname.replace(/^\//, "");
  const port = url.port || "5432";
  console.log(`Target: host=${url.hostname} database=${database} port=${port}`);
  if (url.hostname !== EXPECTED_HOST || database !== "postgres" || port !== "5432") {
    throw new Error("Unexpected production database target.");
  }
}

function parseOptions(args: string[]) {
  const commit = args.includes("--commit");
  const allowEarly = args.includes("--allow-early");
  const actorArg = args.find((arg) => arg.startsWith("--actor-user-id="));
  const targetArg = args.find((arg) => arg.startsWith("--target-date="));
  const phoneArgs = args.filter((arg) => arg.startsWith("--phone="));
  const file = args.find((arg) => !arg.startsWith("--"));
  if (!file) throw new Error("Usage: npx tsx scripts/onboard-from-jd.ts <file.xls> [--commit --actor-user-id=<id>]");
  if (commit && process.env.CONFIRM_PROD !== "YES") throw new Error("Set CONFIRM_PROD=YES for a commit.");
  if (commit && !actorArg) throw new Error("--actor-user-id=<id> is required for a commit.");
  const phones = new Map<string, string>();
  for (const arg of phoneArgs) {
    const value = arg.slice("--phone=".length);
    const separator = value.indexOf("=");
    if (separator < 1) throw new Error("Phone arguments use --phone=<Name>=<number>");
    phones.set(value.slice(0, separator).toUpperCase(), value.slice(separator + 1));
  }
  return {
    commit,
    allowEarly,
    actorUserId: actorArg?.slice("--actor-user-id=".length) ?? "dry-run",
    targetDate: targetArg?.slice("--target-date=".length) ?? istDateKey(addDays(istDateKey(), 1)),
    file,
    phones,
  };
}

async function main() {
  const options = parseOptions(process.argv.slice(2));
  const workbook = XLSX.readFile(options.file, { cellDates: true, cellFormula: false });
  const parsed = parseJobDescriptionWorkbook(workbook);

  if (!options.commit) {
    console.log(`Dry run: ${parsed.length} employees / ${parsed.reduce((sum, entry) => sum + entry.tasks.length, 0)} lines.`);
    for (const entry of parsed) console.log(`${entry.sourceName} | ${entry.tasks.length} lines`);
    return;
  }

  const url = directUrl();
  printTarget(url);
  const now = DateTime.now().setZone("Asia/Kolkata");
  if (now.hour < 20 && !options.allowEarly) {
    throw new Error("Refusing a production commit before 20:00 IST; use --allow-early only with explicit approval.");
  }
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for a commit.");

  const employees = parsed.map((entry) => ({
    ...entry,
    phone: options.phones.get(entry.sourceName.toUpperCase()),
    matchStatus: "create" as const,
  }));
  const result = await runOnboarding(prisma, options.actorUserId, options.targetDate, employees);
  console.log(JSON.stringify(result));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
