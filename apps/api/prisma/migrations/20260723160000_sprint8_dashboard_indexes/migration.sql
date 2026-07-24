-- Sprint 8: composite indexes for dashboard aggregations
CREATE INDEX IF NOT EXISTS "Payment_tenantId_status_paidAt_idx"
  ON "Payment"("tenantId", "status", "paidAt");

CREATE INDEX IF NOT EXISTS "Attendance_tenantId_accessStatus_checkInTime_idx"
  ON "Attendance"("tenantId", "accessStatus", "checkInTime");

CREATE INDEX IF NOT EXISTS "Subscription_tenantId_status_endDate_idx"
  ON "Subscription"("tenantId", "status", "endDate");

CREATE INDEX IF NOT EXISTS "Customer_tenantId_createdAt_idx"
  ON "Customer"("tenantId", "createdAt");

CREATE INDEX IF NOT EXISTS "Invoice_tenantId_status_idx"
  ON "Invoice"("tenantId", "status");
