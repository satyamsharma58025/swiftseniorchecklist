# ADR 0002: Admin role model

- Status: Proposed — awaiting owner decision
- Date: 2026-12-13

## Proposed decision

If approved, `MANAGER` retains all read/write access. `SENIOR` gets read-only access to `/admin/*` and `/api/admin/*`; write controls are hidden, and write handlers return the existing 403 response.

## Rationale

The current proxy permits SENIOR on admin pages while manager-only handlers reject writes. The proposed read-only model preserves visibility without changing authorization semantics.

## Consequences

- Route policy and API authorization must agree.
- Admin UI must hide mutation controls for SENIOR.
- Tests will assert that SENIOR can read and cannot mutate.
