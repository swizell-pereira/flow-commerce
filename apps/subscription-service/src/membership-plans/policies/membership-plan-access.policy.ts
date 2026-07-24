import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import {
  assertOwnerOrAdmin,
  assertStaffOrAbove,
} from '../../common/utils/role-access.util';

@Injectable()
export class MembershipPlanAccessPolicy {
  assertCanRead(actor: AuthenticatedUser): void {
    assertStaffOrAbove(actor, 'Insufficient permissions for membership plans');
  }

  assertCanWrite(actor: AuthenticatedUser): void {
    assertOwnerOrAdmin(
      actor,
      'Only OWNER or ADMIN can manage membership plans',
    );
  }
}
