-- Sprint 7: Attendance & access control

CREATE TYPE "AccessStatus" AS ENUM ('ALLOWED', 'DENIED');
CREATE TYPE "AccessDenialReason" AS ENUM (
  'NO_ACTIVE_SUBSCRIPTION',
  'SUBSCRIPTION_EXPIRED',
  'SUBSCRIPTION_FROZEN',
  'SUBSCRIPTION_CANCELLED',
  'CUSTOMER_INACTIVE',
  'PLAN_INACTIVE',
  'ALREADY_CHECKED_IN',
  'VISIT_LIMIT_REACHED',
  'PLAN_CAPACITY_REACHED',
  'NOT_CHECKED_IN',
  'ALREADY_CHECKED_OUT'
);
CREATE TYPE "AttendanceEventType" AS ENUM (
  'CUSTOMER_CHECKED_IN',
  'CUSTOMER_CHECKED_OUT',
  'ACCESS_DENIED'
);

CREATE TABLE "Attendance" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "customerId" UUID NOT NULL,
  "subscriptionId" UUID,
  "checkInTime" TIMESTAMP(3) NOT NULL,
  "checkOutTime" TIMESTAMP(3),
  "accessStatus" "AccessStatus" NOT NULL,
  "denialReason" "AccessDenialReason",
  "attendedBy" UUID,
  "notes" TEXT,
  "createdBy" UUID,
  "updatedBy" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AttendanceEvent" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "attendanceId" UUID NOT NULL,
  "eventType" "AttendanceEventType" NOT NULL,
  "metadata" JSONB,
  "createdBy" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AttendanceEvent_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Attendance"
  ADD CONSTRAINT "Attendance_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Attendance"
  ADD CONSTRAINT "Attendance_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Attendance"
  ADD CONSTRAINT "Attendance_subscriptionId_fkey"
  FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AttendanceEvent"
  ADD CONSTRAINT "AttendanceEvent_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AttendanceEvent"
  ADD CONSTRAINT "AttendanceEvent_attendanceId_fkey"
  FOREIGN KEY ("attendanceId") REFERENCES "Attendance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "Attendance_tenantId_idx" ON "Attendance"("tenantId");
CREATE INDEX "Attendance_customerId_idx" ON "Attendance"("customerId");
CREATE INDEX "Attendance_subscriptionId_idx" ON "Attendance"("subscriptionId");
CREATE INDEX "Attendance_accessStatus_idx" ON "Attendance"("accessStatus");
CREATE INDEX "Attendance_checkInTime_idx" ON "Attendance"("checkInTime");
CREATE INDEX "Attendance_tenantId_customerId_idx" ON "Attendance"("tenantId", "customerId");
CREATE INDEX "Attendance_tenantId_checkInTime_idx" ON "Attendance"("tenantId", "checkInTime");
CREATE INDEX "Attendance_tenantId_accessStatus_idx" ON "Attendance"("tenantId", "accessStatus");
CREATE INDEX "Attendance_tenantId_customerId_checkOutTime_idx"
  ON "Attendance"("tenantId", "customerId", "checkOutTime");

CREATE INDEX "AttendanceEvent_tenantId_idx" ON "AttendanceEvent"("tenantId");
CREATE INDEX "AttendanceEvent_attendanceId_idx" ON "AttendanceEvent"("attendanceId");
CREATE INDEX "AttendanceEvent_eventType_idx" ON "AttendanceEvent"("eventType");
CREATE INDEX "AttendanceEvent_createdAt_idx" ON "AttendanceEvent"("createdAt");
CREATE INDEX "AttendanceEvent_tenantId_attendanceId_idx"
  ON "AttendanceEvent"("tenantId", "attendanceId");
