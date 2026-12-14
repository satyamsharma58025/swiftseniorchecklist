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
