import { ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import { UserRole } from '@flowcommerce/shared-auth';

@Injectable()
export class DashboardAccessPolicy {
  assertCanReadOperations(actor: AuthenticatedUser): void {
    if (
      ![UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF].includes(actor.role)
    ) {
      throw new ForbiddenException({
        message: 'Insufficient permissions for dashboard',
        errorCode: 'AUTH_FORBIDDEN',
      });
    }
  }

  assertCanReadFinance(actor: AuthenticatedUser): void {
    if (actor.role !== UserRole.OWNER && actor.role !== UserRole.ADMIN) {
      throw new ForbiddenException({
        message: 'Only OWNER or ADMIN can view financial dashboard analytics',
        errorCode: 'AUTH_FORBIDDEN',
      });
    }
  }
}
