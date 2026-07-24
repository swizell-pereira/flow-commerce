-- CreateTable
CREATE TABLE "ProcessedEvent" (
    "eventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "tenantId" UUID NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProcessedEvent_pkey" PRIMARY KEY ("eventId")
);

CREATE TABLE "TenantProjection" (
    "tenantId" UUID NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TenantProjection_pkey" PRIMARY KEY ("tenantId")
);

CREATE TABLE "TenantCounters" (
    "tenantId" UUID NOT NULL,
    "totalCustomers" INTEGER NOT NULL DEFAULT 0,
    "activeCustomers" INTEGER NOT NULL DEFAULT 0,
    "inactiveCustomers" INTEGER NOT NULL DEFAULT 0,
    "totalMembershipPlans" INTEGER NOT NULL DEFAULT 0,
    "activeMembershipPlans" INTEGER NOT NULL DEFAULT 0,
    "activeSubscriptions" INTEGER NOT NULL DEFAULT 0,
    "frozenSubscriptions" INTEGER NOT NULL DEFAULT 0,
    "expiredSubscriptions" INTEGER NOT NULL DEFAULT 0,
    "cancelledSubscriptions" INTEGER NOT NULL DEFAULT 0,
    "pendingSubscriptions" INTEGER NOT NULL DEFAULT 0,
    "outstandingInvoices" INTEGER NOT NULL DEFAULT 0,
    "outstandingInvoiceAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "membersCurrentlyInside" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TenantCounters_pkey" PRIMARY KEY ("tenantId")
);

CREATE TABLE "PaymentFact" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "paymentMethod" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "isRefund" BOOLEAN NOT NULL DEFAULT false,
    "sourceEventId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PaymentFact_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AttendanceFact" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "attendanceId" UUID,
    "customerId" UUID,
    "accessStatus" TEXT NOT NULL,
    "checkInTime" TIMESTAMP(3) NOT NULL,
    "checkOutTime" TIMESTAMP(3),
    "durationMinutes" INTEGER,
    "hourOfDay" INTEGER,
    "weekday" TEXT,
    "sourceEventId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AttendanceFact_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CustomerFact" (
    "tenantId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomerFact_pkey" PRIMARY KEY ("tenantId","customerId")
);

CREATE TABLE "MembershipPlanFact" (
    "tenantId" UUID NOT NULL,
    "membershipPlanId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MembershipPlanFact_pkey" PRIMARY KEY ("tenantId","membershipPlanId")
);

CREATE TABLE "SubscriptionFact" (
    "tenantId" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "membershipPlanId" UUID NOT NULL,
    "planName" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL,
    "endDate" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SubscriptionFact_pkey" PRIMARY KEY ("tenantId","subscriptionId")
);

CREATE TABLE "SubscriptionLifecycleFact" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "eventType" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "sourceEventId" TEXT NOT NULL,
    CONSTRAINT "SubscriptionLifecycleFact_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PaymentFact_sourceEventId_key" ON "PaymentFact"("sourceEventId");
CREATE INDEX "PaymentFact_tenantId_paidAt_idx" ON "PaymentFact"("tenantId", "paidAt");
CREATE INDEX "PaymentFact_tenantId_paymentId_idx" ON "PaymentFact"("tenantId", "paymentId");
CREATE UNIQUE INDEX "AttendanceFact_sourceEventId_key" ON "AttendanceFact"("sourceEventId");
CREATE INDEX "AttendanceFact_tenantId_checkInTime_idx" ON "AttendanceFact"("tenantId", "checkInTime");
CREATE INDEX "CustomerFact_tenantId_createdAt_idx" ON "CustomerFact"("tenantId", "createdAt");
CREATE INDEX "CustomerFact_tenantId_status_idx" ON "CustomerFact"("tenantId", "status");
CREATE INDEX "MembershipPlanFact_tenantId_status_idx" ON "MembershipPlanFact"("tenantId", "status");
CREATE INDEX "SubscriptionFact_tenantId_status_idx" ON "SubscriptionFact"("tenantId", "status");
CREATE INDEX "SubscriptionFact_tenantId_endDate_idx" ON "SubscriptionFact"("tenantId", "endDate");
CREATE INDEX "SubscriptionFact_tenantId_membershipPlanId_idx" ON "SubscriptionFact"("tenantId", "membershipPlanId");
CREATE UNIQUE INDEX "SubscriptionLifecycleFact_sourceEventId_key" ON "SubscriptionLifecycleFact"("sourceEventId");
CREATE INDEX "SubscriptionLifecycleFact_tenantId_occurredAt_idx" ON "SubscriptionLifecycleFact"("tenantId", "occurredAt");
CREATE INDEX "SubscriptionLifecycleFact_tenantId_eventType_idx" ON "SubscriptionLifecycleFact"("tenantId", "eventType");
CREATE INDEX "ProcessedEvent_tenantId_idx" ON "ProcessedEvent"("tenantId");
