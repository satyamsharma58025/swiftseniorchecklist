ALTER TABLE "OnboardingRun"
ADD COLUMN "taskCodes" JSONB NOT NULL DEFAULT '[]'::jsonb,
ADD COLUMN "revertedAt" TIMESTAMP(3);
