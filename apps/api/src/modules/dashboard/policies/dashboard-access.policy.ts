import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import {
  assertOwnerOrAdmin,
  assertStaffOrAbove,
} from '../../../common/utils/role-access.util';

@Injectable()
export class DashboardAccessPolicy {
  /** Overview, members, attendance — STAFF+. */
  assertCanReadOperations(actor: AuthenticatedUser): void {
    assertStaffOrAbove(actor, 'Insufficient permissions for dashboard');
  }

  /** Revenue + subscription analytics — OWNER/ADMIN. */
  assertCanReadFinance(actor: AuthenticatedUser): void {
    assertOwnerOrAdmin(
      actor,
      'Only OWNER or ADMIN can view financial dashboard analytics',
    );
  }
}
