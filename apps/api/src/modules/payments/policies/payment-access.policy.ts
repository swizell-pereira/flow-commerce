import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import {
  assertOwnerOrAdmin,
  assertStaffOrAbove,
} from '../../../common/utils/role-access.util';

@Injectable()
export class PaymentAccessPolicy {
  assertCanRead(actor: AuthenticatedUser): void {
    assertStaffOrAbove(actor, 'Insufficient permissions for payments');
  }

  assertCanCreate(actor: AuthenticatedUser): void {
    assertOwnerOrAdmin(actor, 'Only OWNER or ADMIN can create payments');
  }

  assertCanRefund(actor: AuthenticatedUser): void {
    assertOwnerOrAdmin(actor, 'Only OWNER or ADMIN can refund payments');
  }

  assertCanVoid(actor: AuthenticatedUser): void {
    assertOwnerOrAdmin(actor, 'Only OWNER or ADMIN can void payments');
  }
}
