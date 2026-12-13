# ADR 0003: Onboarding execution

- Status: Accepted
- Date: 2026-12-13

## Decision

The onboarding wizard will execute in-app through a server action that calls a shared onboarding service. A companion CLI will reuse the same service.

## Rationale

The UI needs immediate validation and dry-run feedback, while the CLI remains a safe production adapter. A shared service prevents UI and CLI behavior from drifting.

## Requirements

- Serializable transaction with bounded retry on serialization failure.
- Optimistic `updatedAt` guards.
- Idempotency key derived from normalized payload and target date.
- One transaction for employee/task creation, activation, and audit writes.
- `scheduleEffectiveFrom` set to tomorrow IST.
- No writes for a re-run with the same input.

## Consequences

- PR-4 introduces `src/lib/services/onboarding-service.ts`.
- CLI scripts remain thin adapters and cannot bypass service safety checks.
