-- Add Sprint 2 roles. Values cannot be used until this migration commits.
ALTER TYPE "UserRole" ADD VALUE 'OWNER';
ALTER TYPE "UserRole" ADD VALUE 'STAFF';
