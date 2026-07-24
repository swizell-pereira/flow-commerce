-- CreateEnum
CREATE TYPE "DurationUnit" AS ENUM ('DAY', 'WEEK', 'MONTH', 'YEAR');

-- CreateEnum
CREATE TYPE "MembershipPlanStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- Drop old composite index on isActive
DROP INDEX IF EXISTS "MembershipPlan_tenantId_isActive_idx";

-- Add new columns (duration nullable first for backfill)
ALTER TABLE "MembershipPlan"
ADD COLUMN "duration" INTEGER,
ADD COLUMN "durationUnit" "DurationUnit" NOT NULL DEFAULT 'MONTH',
ADD COLUMN "joiningFee" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'INR',
ADD COLUMN "status" "MembershipPlanStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN "maxVisitsPerDay" INTEGER,
ADD COLUMN "maxActiveMembers" INTEGER,
ADD COLUMN "freezeAllowed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "freezeDaysPerYear" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "cancellationNoticeDays" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "taxPercentage" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN "displayOrder" INTEGER NOT NULL DEFAULT 0;

-- Backfill from legacy columns
UPDATE "MembershipPlan"
SET
  "duration" = COALESCE("durationDays", 30),
  "durationUnit" = 'DAY',
  "status" = CASE WHEN "isActive" = true THEN 'ACTIVE'::"MembershipPlanStatus" ELSE 'INACTIVE'::"MembershipPlanStatus" END;

ALTER TABLE "MembershipPlan"
ALTER COLUMN "duration" SET NOT NULL;

-- Drop legacy columns
ALTER TABLE "MembershipPlan"
DROP COLUMN "durationDays",
DROP COLUMN "isActive";

-- Indexes
CREATE INDEX "MembershipPlan_tenantId_status_idx" ON "MembershipPlan"("tenantId", "status");
CREATE INDEX "MembershipPlan_durationUnit_idx" ON "MembershipPlan"("durationUnit");
CREATE INDEX "MembershipPlan_tenantId_deletedAt_idx" ON "MembershipPlan"("tenantId", "deletedAt");
CREATE INDEX "MembershipPlan_displayOrder_idx" ON "MembershipPlan"("displayOrder");
CREATE UNIQUE INDEX "MembershipPlan_tenantId_name_key" ON "MembershipPlan"("tenantId", "name");
