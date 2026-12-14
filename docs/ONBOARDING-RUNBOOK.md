# Onboarding runbook

## UI

1. Set `ENABLE_ONBOARDING_WIZARD=true` for MANAGER rollout.
2. Open `/admin/onboarding`.
3. Enter the employee name and add one or more tasks.
4. For a new employee, supply a phone number.
5. Review the employee match and task details.
6. Resolve every `CONFIRM` and schedule confirmation.
7. Activate for the target date, normally tomorrow IST.
8. Open `/admin/readiness` and verify the intended employees are ready.

The UI is a dry-run preview until **Activate onboarding** is pressed.
`AS PER REQ.` duties remain excluded.

## CLI

Dry-run:

```sh
npx tsx scripts/onboard-from-jd.ts path/to/job-description.xls
```

Production commit (operator only):

```sh
CONFIRM_PROD=YES DIRECT_URL='...' DATABASE_URL='...' \
  npx tsx scripts/onboard-from-jd.ts path/to/job-description.xls \
  --commit --actor-user-id=<user-id> --phone='SONU NISHAD=+910000000001'
```

The CLI refuses commits before 20:00 IST unless `--allow-early` is explicitly
approved. It verifies the production database host and never reads `.env`.

## Activate all inactive recurring tasks

The audit is SELECT-only and never reads `.env`:

```sh
DIRECT_URL='<provided DIRECT_URL>' npx tsx scripts/sow-audit-inactive.ts
```

The activation script defaults to dry-run. It sets every inactive `TaskMaster`
row to `DAILY` with no schedule detail and activates it from the current IST
business date. It does not reactivate an Employee row; tasks for inactive
employees are activated but the employee remains inactive. It warns when an
employee has no valid phone:

```sh
DIRECT_URL='<provided DIRECT_URL>' npx tsx scripts/activate-all-inactive-tasks.ts
```

Operator-only production commit:

```sh
DIRECT_URL='<provided DIRECT_URL>' CONFIRM_PROD=YES \
  npx tsx scripts/activate-all-inactive-tasks.ts \
  --commit --actor-user-id=<user-id> --allow-early
```

The commit prints the activation run ID. Verify it with:

```sh
DIRECT_URL='<provided DIRECT_URL>' \
  npx tsx scripts/activate-all-inactive-tasks.ts \
  --verify --run-id=<run-id> --actor-user-id=<user-id>
```

Rollback only tasks and untouched future rows from that run:

```sh
DIRECT_URL='<provided DIRECT_URL>' CONFIRM_PROD=YES \
  npx tsx scripts/activate-all-inactive-tasks.ts \
  --rollback --commit --run-id=<run-id> --actor-user-id=<user-id> --allow-early
```

Optional phone update (audited through the employee service):

```sh
--set-phone="Full Name=+91XXXXXXXXXX"
```

The `/admin/tasks` master list also provides Activate, Deactivate, and Change
schedule actions for selected tasks. Tasks with invalid schedules open a
frequency-policy preview before saving. Use the "Inactive only" filter or the
inactive-task link on `/admin/readiness` and the dashboard to review them.

## Revert

Use the **Revert this run** action in the wizard. It deactivates tasks created
by that run and removes only untouched PENDING future checklist rows.
DONE, NOT_DONE, and historically modified rows are preserved.

## Coverage report

```sh
DATABASE_URL='...' npx tsx scripts/coverage-report.ts path/to/job-description.xls
```

The report is read-only and lists active, inactive, skipped, and missing
job-description lines.
