-- Architecture quality pass: query-aligned composite indexes
CREATE INDEX IF NOT EXISTS "User_tenantId_isActive_idx" ON "User"("tenantId", "isActive");
CREATE INDEX IF NOT EXISTS "Customer_tenantId_phone_idx" ON "Customer"("tenantId", "phone");
CREATE INDEX IF NOT EXISTS "MembershipPlan_tenantId_displayOrder_idx" ON "MembershipPlan"("tenantId", "displayOrder");
CREATE INDEX IF NOT EXISTS "MembershipPlan_tenantId_price_idx" ON "MembershipPlan"("tenantId", "price");
