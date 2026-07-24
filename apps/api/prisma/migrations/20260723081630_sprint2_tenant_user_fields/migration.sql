-- Soft delete, audit, and tenant branding fields
ALTER TABLE "Tenant" ADD COLUMN "createdBy" UUID,
ADD COLUMN "deletedAt" TIMESTAMP(3),
ADD COLUMN "logo" TEXT,
ADD COLUMN "updatedBy" UUID;

ALTER TABLE "User" ADD COLUMN "createdBy" UUID,
ADD COLUMN "deletedAt" TIMESTAMP(3),
ADD COLUMN "updatedBy" UUID,
ALTER COLUMN "role" SET DEFAULT 'STAFF';

CREATE INDEX "Tenant_deletedAt_idx" ON "Tenant"("deletedAt");
CREATE INDEX "User_role_idx" ON "User"("role");
CREATE INDEX "User_deletedAt_idx" ON "User"("deletedAt");
CREATE INDEX "User_tenantId_deletedAt_idx" ON "User"("tenantId", "deletedAt");

-- Legacy tenant creators were ADMIN; map to OWNER for Sprint 2 RBAC.
UPDATE "User" SET role = 'OWNER' WHERE role = 'ADMIN';
