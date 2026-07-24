-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('PENDING', 'ACTIVE', 'FROZEN', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SubscriptionLifecycleEventType" AS ENUM ('CREATED', 'UPDATED', 'ACTIVATED', 'FROZEN', 'UNFROZEN', 'CANCELLED', 'RENEWED', 'UPGRADED', 'DOWNGRADED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "DurationUnit" AS ENUM ('DAY', 'WEEK', 'MONTH', 'YEAR');

-- CreateEnum
CREATE TYPE "MembershipPlanStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateTable
CREATE TABLE "MembershipPlan" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "duration" INTEGER NOT NULL,
    "durationUnit" "DurationUnit" NOT NULL DEFAULT 'MONTH',
    "price" DECIMAL(12,2) NOT NULL,
    "joiningFee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "MembershipPlanStatus" NOT NULL DEFAULT 'ACTIVE',
    "maxVisitsPerDay" INTEGER,
    "maxActiveMembers" INTEGER,
    "freezeAllowed" BOOLEAN NOT NULL DEFAULT false,
    "freezeDaysPerYear" INTEGER NOT NULL DEFAULT 0,
    "cancellationNoticeDays" INTEGER NOT NULL DEFAULT 0,
    "taxPercentage" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdBy" UUID,
    "updatedBy" UUID,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MembershipPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "membershipPlanId" UUID NOT NULL,
    "customerFirstName" TEXT,
    "customerLastName" TEXT,
    "customerEmail" TEXT,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "nextBillingDate" DATE,
    "planPrice" DECIMAL(12,2) NOT NULL,
    "joiningFee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "taxPercentage" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "amountPaid" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "autoRenew" BOOLEAN NOT NULL DEFAULT false,
    "freezeStartDate" DATE,
    "freezeEndDate" DATE,
    "freezeDaysUsedYear" INTEGER NOT NULL DEFAULT 0,
    "freezeUsageYear" INTEGER,
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "createdBy" UUID,
    "updatedBy" UUID,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

-- CreateIndex
CREATE INDEX "MembershipPlan_tenantId_idx" ON "MembershipPlan"("tenantId");

-- CreateIndex
CREATE INDEX "MembershipPlan_tenantId_status_idx" ON "MembershipPlan"("tenantId", "status");

-- CreateIndex
CREATE INDEX "MembershipPlan_durationUnit_idx" ON "MembershipPlan"("durationUnit");

-- CreateIndex
CREATE INDEX "MembershipPlan_deletedAt_idx" ON "MembershipPlan"("deletedAt");

-- CreateIndex
CREATE INDEX "MembershipPlan_tenantId_deletedAt_idx" ON "MembershipPlan"("tenantId", "deletedAt");

-- CreateIndex
CREATE INDEX "MembershipPlan_displayOrder_idx" ON "MembershipPlan"("displayOrder");

-- CreateIndex
CREATE INDEX "MembershipPlan_tenantId_displayOrder_idx" ON "MembershipPlan"("tenantId", "displayOrder");

-- CreateIndex
CREATE UNIQUE INDEX "MembershipPlan_tenantId_name_key" ON "MembershipPlan"("tenantId", "name");

-- CreateIndex
CREATE INDEX "Subscription_tenantId_idx" ON "Subscription"("tenantId");

-- CreateIndex
CREATE INDEX "Subscription_customerId_idx" ON "Subscription"("customerId");

-- CreateIndex
CREATE INDEX "Subscription_membershipPlanId_idx" ON "Subscription"("membershipPlanId");

-- CreateIndex
CREATE INDEX "Subscription_status_idx" ON "Subscription"("status");

-- CreateIndex
CREATE INDEX "Subscription_endDate_idx" ON "Subscription"("endDate");

-- CreateIndex
CREATE INDEX "Subscription_deletedAt_idx" ON "Subscription"("deletedAt");

-- CreateIndex
CREATE INDEX "Subscription_tenantId_deletedAt_idx" ON "Subscription"("tenantId", "deletedAt");

-- CreateIndex
CREATE INDEX "Subscription_tenantId_status_idx" ON "Subscription"("tenantId", "status");

-- CreateIndex
CREATE INDEX "Subscription_tenantId_customerId_status_idx" ON "Subscription"("tenantId", "customerId", "status");

-- CreateIndex
CREATE INDEX "Subscription_tenantId_membershipPlanId_status_idx" ON "Subscription"("tenantId", "membershipPlanId", "status");

-- CreateIndex
CREATE INDEX "Subscription_tenantId_startDate_endDate_idx" ON "Subscription"("tenantId", "startDate", "endDate");

-- CreateIndex
CREATE INDEX "Subscription_tenantId_status_endDate_idx" ON "Subscription"("tenantId", "status", "endDate");

-- CreateIndex
CREATE INDEX "SubscriptionLifecycleEvent_tenantId_idx" ON "SubscriptionLifecycleEvent"("tenantId");

-- CreateIndex
CREATE INDEX "SubscriptionLifecycleEvent_subscriptionId_idx" ON "SubscriptionLifecycleEvent"("subscriptionId");

-- CreateIndex
CREATE INDEX "SubscriptionLifecycleEvent_eventType_idx" ON "SubscriptionLifecycleEvent"("eventType");

-- CreateIndex
CREATE INDEX "SubscriptionLifecycleEvent_createdAt_idx" ON "SubscriptionLifecycleEvent"("createdAt");

-- CreateIndex
CREATE INDEX "SubscriptionLifecycleEvent_tenantId_subscriptionId_idx" ON "SubscriptionLifecycleEvent"("tenantId", "subscriptionId");

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_membershipPlanId_fkey" FOREIGN KEY ("membershipPlanId") REFERENCES "MembershipPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionLifecycleEvent" ADD CONSTRAINT "SubscriptionLifecycleEvent_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

