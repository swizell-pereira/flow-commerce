import { ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import { UserRole } from '@flowcommerce/shared-auth';

@Injectable()
export class AttendanceAccessPolicy {
  assertCanOperate(actor: AuthenticatedUser): void {
    if (
      ![UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF].includes(actor.role)
    ) {
      throw new ForbiddenException({
        message: 'Insufficient permissions for attendance',
        errorCode: 'AUTH_FORBIDDEN',
      });
    }
  }
}
