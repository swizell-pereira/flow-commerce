import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import {
  assertOwnerOrAdmin,
  assertStaffOrAbove,
} from '../../../common/utils/role-access.util';

@Injectable()
export class SubscriptionAccessPolicy {
  assertCanRead(actor: AuthenticatedUser): void {
    assertStaffOrAbove(actor, 'Insufficient permissions for subscriptions');
  }

  assertCanCreate(actor: AuthenticatedUser): void {
    assertStaffOrAbove(actor, 'Insufficient permissions for subscriptions');
  }

  /** Freeze, unfreeze, renew — desk operations for STAFF+. */
  assertCanOperate(actor: AuthenticatedUser): void {
    assertStaffOrAbove(actor, 'Insufficient permissions for subscriptions');
  }

  /** Cancel, upgrade, downgrade, PATCH — OWNER/ADMIN only. */
  assertCanManage(actor: AuthenticatedUser): void {
    assertOwnerOrAdmin(
      actor,
      'Only OWNER or ADMIN can manage subscription lifecycle changes',
    );
  }
}
