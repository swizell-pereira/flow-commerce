import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ErrorCode } from '@flowcommerce/shared-types';

export function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

/**
 * Re-throw unique constraint violations as a ConflictException.
 * Call inside catch blocks after create/update.
 */
export function throwIfUniqueConstraint(
  error: unknown,
  message: string,
  errorCode: ErrorCode,
): never {
  if (isUniqueConstraintError(error)) {
    throw new ConflictException({ message, errorCode });
  }
  throw error;
}
