import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ErrorCode } from '../constants/error-codes';
import type { AuthenticatedUser } from '../interfaces/authenticated-user.interface';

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

export function isOwnerOrAdmin(actor: AuthenticatedUser): boolean {
  return actor.role === UserRole.OWNER || actor.role === UserRole.ADMIN;
}
