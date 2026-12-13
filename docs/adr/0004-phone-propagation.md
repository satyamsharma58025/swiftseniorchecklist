# ADR 0004: Phone propagation

- Status: Accepted
- Date: 2026-12-13

## Decision

When `Employee.phone` changes, update `DailyChecklistItem.employeePhone` only for PENDING rows dated today or later, in the same transaction as the employee update.

## Rationale

Dispatch uses the checklist snapshot. Updating only PENDING future rows keeps the next message current while preserving DONE and historical records.

## Rules

- Normalize phone to E.164 before saving.
- Use the IST today date key for the lower bound.
- Never update DONE or NOT_DONE rows.
- Never update rows before today.
- Return the number of propagated rows in the mutation result.

## Consequences

- PR-2 adds a PostgreSQL integration test for PENDING future propagation and DONE-row preservation.
