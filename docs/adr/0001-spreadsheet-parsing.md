# ADR 0001: Spreadsheet parsing

- Status: Proposed — awaiting owner decision
- Date: 2026-12-13

## Proposed decision

If approved, PR-4 will replace `xlsx` with `exceljs` for server-side job-description uploads. The parser will run only in a server action or API route, never in the browser.

## Constraints

- Maximum file size: 5 MB.
- Maximum sheets: 60.
- Maximum rows per sheet: 500.
- Ignore columns beyond 12.
- Reject encrypted workbooks, macros, external links, and formula cells.
- Convert spreadsheet strings to plain text and neutralize strings beginning with `=`, `+`, `-`, or `@` before any export.
- Enforce a timeout and return a bounded validation error.

## Rationale

If approved, `exceljs` provides explicit workbook parsing controls and avoids the known `xlsx@0.18.5` prototype-pollution and ReDoS exposure. Server-only parsing keeps untrusted workbook content out of client bundles.

## Consequences

- PR-4 must add `exceljs`, a hostile-fixture test, and upload limits.
- Existing CLI importers remain available during migration.
- A workbook that violates the limits is rejected before database access.
