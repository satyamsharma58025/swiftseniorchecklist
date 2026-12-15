CREATE INDEX CONCURRENTLY IF NOT EXISTS "TaskMaster_employeeId_idx"
ON "TaskMaster"("employeeId");

CREATE INDEX CONCURRENTLY IF NOT EXISTS "Reassignment_taskMasterId_effectiveDate_idx"
ON "Reassignment"("taskMasterId", "effectiveDate");

CREATE INDEX CONCURRENTLY IF NOT EXISTS "TaskPause_taskMasterId_startDate_endDate_idx"
ON "TaskPause"("taskMasterId", "startDate", "endDate");

CREATE INDEX CONCURRENTLY IF NOT EXISTS "TaskPause_startDate_endDate_idx"
ON "TaskPause"("startDate", "endDate");

CREATE INDEX CONCURRENTLY IF NOT EXISTS "ActivityLog_checklistItemId_idx"
ON "ActivityLog"("checklistItemId");

CREATE INDEX CONCURRENTLY IF NOT EXISTS "EscalationLog_checklistItemId_idx"
ON "EscalationLog"("checklistItemId");

CREATE INDEX CONCURRENTLY IF NOT EXISTS "NotificationLog_checklistItemId_idx"
ON "NotificationLog"("checklistItemId");

CREATE INDEX CONCURRENTLY IF NOT EXISTS "NotificationLog_templateName_status_attemptedAt_idx"
ON "NotificationLog"("templateName", "status", "attemptedAt");

CREATE INDEX CONCURRENTLY IF NOT EXISTS "DispatchLog_employeeId_idx"
ON "DispatchLog"("employeeId");
