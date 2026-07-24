import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ErrorCode } from '@flowcommerce/shared-types';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';

const STAFF_OR_ABOVE: UserRole[] = [
  UserRole.OWNER,
  UserRole.ADMIN,
  UserRole.STAFF,
];

export function assertStaffOrAbove(
  actor: AuthenticatedUser,
  message = 'Insufficient permissions',
): void {
  if (!STAFF_OR_ABOVE.includes(actor.role as UserRole)) {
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

export function isOwnerOrAdmin(actor: AuthenticatedUser): boolean {
  return actor.role === UserRole.OWNER || actor.role === UserRole.ADMIN;
}
