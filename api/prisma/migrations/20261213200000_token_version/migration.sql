-- Access tokens include this number. Raising it signs the person out immediately.
ALTER TABLE "Employee" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;
