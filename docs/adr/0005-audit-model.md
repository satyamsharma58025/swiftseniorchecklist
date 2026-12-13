# ADR 0005: Audit model

- Status: Accepted
- Date: 2026-12-13

## Decision

Employee mutations will use a new additive `EmployeeChange` table. Task mutations will continue to use `TaskMasterChange`.

## Schema

`EmployeeChange` will contain:

- `id`
- `employeeId`
- `actorUserId`
- `changes` JSON
- `reason` nullable text
- `createdAt`

## Rationale

Employee changes need the same auditable before/after history as task changes. A separate table preserves task history and avoids changing existing task semantics.

## Consequences

- PR-2 adds an additive migration and service write path.
- Audit views will be added in PR-6.
- No existing table is renamed or dropped.
