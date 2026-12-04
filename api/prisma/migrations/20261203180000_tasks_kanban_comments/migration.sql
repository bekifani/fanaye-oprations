-- Task statuses for the Kanban board: NOT_STARTED, IN_PROGRESS, BLOCKED, DONE, SKIPPED.
-- Existing rows are mapped: BACKLOG/TODO -> NOT_STARTED, UNDER_REVIEW -> IN_PROGRESS, COMPLETED -> DONE.

CREATE TYPE "TaskStatus_new" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'DONE', 'SKIPPED');

ALTER TABLE "Task" ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "Task" ALTER COLUMN "status" TYPE "TaskStatus_new" USING (
  CASE "status"::text
    WHEN 'BACKLOG' THEN 'NOT_STARTED'
    WHEN 'TODO' THEN 'NOT_STARTED'
    WHEN 'UNDER_REVIEW' THEN 'IN_PROGRESS'
    WHEN 'COMPLETED' THEN 'DONE'
    ELSE "status"::text
  END
)::"TaskStatus_new";

DROP TYPE "TaskStatus";
ALTER TYPE "TaskStatus_new" RENAME TO "TaskStatus";
ALTER TABLE "Task" ALTER COLUMN "status" SET DEFAULT 'NOT_STARTED';

-- Management comments are flagged so the UI can show them apart from member comments.
ALTER TABLE "TaskComment" ADD COLUMN "management" BOOLEAN NOT NULL DEFAULT false;
