-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "GlobalRole" ADD VALUE 'TECH_LEAD';
ALTER TYPE "GlobalRole" ADD VALUE 'STRATEGY_CUSTOMER_RELATIONS';
ALTER TYPE "GlobalRole" ADD VALUE 'SOCIAL_MEDIA_MANAGER';
