-- Recurring tasks: a template plus one task instance per occurrence date.
ALTER TABLE "Task" ADD COLUMN "templateId" TEXT;
ALTER TABLE "Task" ADD COLUMN "occurrenceDate" DATE;

CREATE TABLE "TaskTemplate" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
  "position" TEXT,
  "assigneeId" TEXT,
  "createdById" TEXT NOT NULL,
  "recurrence" "ChecklistRecurrence" NOT NULL DEFAULT 'EVERY_WORKDAY',
  "weekdays" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TaskTemplate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Task_templateId_occurrenceDate_key" ON "Task"("templateId", "occurrenceDate");
CREATE INDEX "TaskTemplate_projectId_active_idx" ON "TaskTemplate"("projectId", "active");

ALTER TABLE "Task" ADD CONSTRAINT "Task_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "TaskTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "TaskTemplate" ADD CONSTRAINT "TaskTemplate_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TaskTemplate" ADD CONSTRAINT "TaskTemplate_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "TaskTemplate" ADD CONSTRAINT "TaskTemplate_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
