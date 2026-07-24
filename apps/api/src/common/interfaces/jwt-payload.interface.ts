import { UserRole } from '@prisma/client';

/**
 * Claims embedded in access tokens.
 * Keep this payload free of PII (no email, names, etc.).
 */
export interface JwtPayload {
  sub: string;
  tenantId: string;
  role: UserRole;
  tokenVersion: number;
}
