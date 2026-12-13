CREATE TABLE "EmployeeChange" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "changes" JSONB NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeChange_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "EmployeeChange_employeeId_createdAt_idx" ON "EmployeeChange"("employeeId", "createdAt");

ALTER TABLE "EmployeeChange" ADD CONSTRAINT "EmployeeChange_employeeId_fkey"
FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
