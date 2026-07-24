import { ForbiddenException } from '@nestjs/common';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import { UserRole } from '@flowcommerce/shared-auth';
import { ErrorCode } from '../constants/error-codes';

const STAFF_OR_ABOVE: UserRole[] = [
  UserRole.OWNER,
  UserRole.ADMIN,
  UserRole.STAFF,
];

export function assertStaffOrAbove(
  actor: AuthenticatedUser,
  message = 'Insufficient permissions',
): void {
  if (!STAFF_OR_ABOVE.includes(actor.role)) {
    throw new ForbiddenException({
      message,
      errorCode: ErrorCode.AUTH_FORBIDDEN,
    });
  }
}

export function assertOwnerOrAdmin(
  actor: AuthenticatedUser,
  message = 'Only OWNER or ADMIN can perform this action',
): void {
  if (actor.role !== UserRole.OWNER && actor.role !== UserRole.ADMIN) {
    throw new ForbiddenException({
      message,
      errorCode: ErrorCode.AUTH_FORBIDDEN,
    });
  }
}
