CREATE TABLE "TaskCodeSequence" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "nextValue" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "TaskCodeSequence_pkey" PRIMARY KEY ("id")
);
