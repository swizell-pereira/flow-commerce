-- Sprint 5: expand Subscription lifecycle model + replace PAUSED with FROZEN/PENDING

-- Rebuild SubscriptionStatus enum (PENDING, ACTIVE, FROZEN, EXPIRED, CANCELLED)
CREATE TYPE "SubscriptionStatus_new" AS ENUM (
  'PENDING',
  'ACTIVE',
  'FROZEN',
  'EXPIRED',
  'CANCELLED'
);

ALTER TABLE "Subscription" ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "Subscription"
  ALTER COLUMN "status" TYPE "SubscriptionStatus_new"
  USING (
    CASE
      WHEN "status"::text = 'PAUSED' THEN 'FROZEN'::"SubscriptionStatus_new"
      ELSE "status"::text::"SubscriptionStatus_new"
    END
  );

DROP TYPE "SubscriptionStatus";
ALTER TYPE "SubscriptionStatus_new" RENAME TO "SubscriptionStatus";

ALTER TABLE "Subscription" ALTER COLUMN "status" SET DEFAULT 'ACTIVE'::"SubscriptionStatus";

-- Pricing snapshot + freeze / cancellation fields
ALTER TABLE "Subscription"
  ADD COLUMN IF NOT EXISTS "nextBillingDate" DATE,
  ADD COLUMN IF NOT EXISTS "planPrice" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "joiningFee" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "taxPercentage" DECIMAL(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "amountPaid" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS "freezeStartDate" DATE,
  ADD COLUMN IF NOT EXISTS "freezeEndDate" DATE,
  ADD COLUMN IF NOT EXISTS "freezeDaysUsedYear" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "freezeUsageYear" INTEGER,
  ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancellationReason" TEXT;

-- Backfill required pricing columns for any stub rows
UPDATE "Subscription" AS s
SET
  "planPrice" = COALESCE(s."planPrice", p."price"),
  "joiningFee" = COALESCE(s."joiningFee", p."joiningFee"),
  "taxPercentage" = COALESCE(s."taxPercentage", p."taxPercentage"),
  "currency" = COALESCE(NULLIF(s."currency", ''), p."currency", 'INR'),
  "amountPaid" = COALESCE(
    s."amountPaid",
    p."price" + p."joiningFee" + (p."price" * p."taxPercentage" / 100)
  )
FROM "MembershipPlan" AS p
WHERE p."id" = s."membershipPlanId"
  AND (s."planPrice" IS NULL OR s."amountPaid" IS NULL);

UPDATE "Subscription"
SET
  "planPrice" = COALESCE("planPrice", 0),
  "amountPaid" = COALESCE("amountPaid", 0)
WHERE "planPrice" IS NULL OR "amountPaid" IS NULL;

ALTER TABLE "Subscription"
  ALTER COLUMN "planPrice" SET NOT NULL,
  ALTER COLUMN "amountPaid" SET NOT NULL;

CREATE TYPE "SubscriptionLifecycleEventType" AS ENUM (
  'CREATED',
  'UPDATED',
  'ACTIVATED',
  'FROZEN',
  'UNFROZEN',
  'CANCELLED',
  'RENEWED',
  'UPGRADED',
  'DOWNGRADED',
  'EXPIRED'
);

CREATE TABLE "SubscriptionLifecycleEvent" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "subscriptionId" UUID NOT NULL,
  "eventType" "SubscriptionLifecycleEventType" NOT NULL,
  "fromStatus" "SubscriptionStatus",
  "toStatus" "SubscriptionStatus",
  "fromPlanId" UUID,
  "toPlanId" UUID,
  "metadata" JSONB,
  "createdBy" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SubscriptionLifecycleEvent_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "SubscriptionLifecycleEvent"
  ADD CONSTRAINT "SubscriptionLifecycleEvent_subscriptionId_fkey"
  FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "Subscription_membershipPlanId_idx" ON "Subscription"("membershipPlanId");
CREATE INDEX "Subscription_endDate_idx" ON "Subscription"("endDate");
CREATE INDEX "Subscription_tenantId_deletedAt_idx" ON "Subscription"("tenantId", "deletedAt");
CREATE INDEX "Subscription_tenantId_status_idx" ON "Subscription"("tenantId", "status");
CREATE INDEX "Subscription_tenantId_membershipPlanId_status_idx"
  ON "Subscription"("tenantId", "membershipPlanId", "status");
CREATE INDEX "Subscription_tenantId_startDate_endDate_idx"
  ON "Subscription"("tenantId", "startDate", "endDate");

CREATE INDEX "SubscriptionLifecycleEvent_tenantId_idx"
  ON "SubscriptionLifecycleEvent"("tenantId");
CREATE INDEX "SubscriptionLifecycleEvent_subscriptionId_idx"
  ON "SubscriptionLifecycleEvent"("subscriptionId");
CREATE INDEX "SubscriptionLifecycleEvent_eventType_idx"
  ON "SubscriptionLifecycleEvent"("eventType");
CREATE INDEX "SubscriptionLifecycleEvent_createdAt_idx"
  ON "SubscriptionLifecycleEvent"("createdAt");
CREATE INDEX "SubscriptionLifecycleEvent_tenantId_subscriptionId_idx"
  ON "SubscriptionLifecycleEvent"("tenantId", "subscriptionId");
