CREATE TABLE "OnboardingRun" (
    "id" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "targetDate" DATE NOT NULL,
    "actorUserId" TEXT NOT NOT NULL,
    "status" TEXT NOT NULL,
    "employeeCount" INTEGER NOT NULL,
    "taskCount" INTEGER NOT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OnboardingRun_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OnboardingRun_idempotencyKey_key" ON "OnboardingRun"("idempotencyKey");
CREATE INDEX "OnboardingRun_targetDate_createdAt_idx" ON "OnboardingRun"("targetDate", "createdAt");
