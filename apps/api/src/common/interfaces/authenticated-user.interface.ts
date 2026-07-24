import { UserRole } from '@prisma/client';

/**
 * Authenticated principal attached to the request after JwtStrategy validation.
 */
export interface AuthenticatedUser {
  id: string;
  tenantId: string;
  role: UserRole;
  tokenVersion: number;
  email: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
}
