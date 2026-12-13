# Local testing

The local test database is disposable and uses the same PostgreSQL 16 image and
database name as CI.

## Start the database

```sh
docker compose up -d postgres
docker compose exec postgres pg_isready -U postgres -d swift_senior_checklist_test
```

## Set the CI-compatible environment

```sh
export DATABASE_URL='postgresql://postgres@localhost:5432/swift_senior_checklist_test?schema=public'
export DIRECT_URL='postgresql://postgres@localhost:5432/swift_senior_checklist_test?schema=public'
export TEST_DATABASE_URL='postgresql://postgres@localhost:5432/swift_senior_checklist_test?schema=public'
export TZ='UTC'
```

## Prepare and run

```sh
npx prisma generate
npx prisma migrate deploy
npx tsc --noEmit
npm run lint
npx vitest run
npm run test:ui:shell
```

The test database is local only. Do not use production `DATABASE_URL` or
`DIRECT_URL` values. Run `docker compose down` when finished.
