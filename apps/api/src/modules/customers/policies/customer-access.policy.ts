import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import {
  assertOwnerOrAdmin,
  assertStaffOrAbove,
} from '../../../common/utils/role-access.util';

@Injectable()
export class CustomerAccessPolicy {
  assertCanRead(actor: AuthenticatedUser): void {
    assertStaffOrAbove(actor, 'Insufficient permissions for customer access');
  }

  assertCanWrite(actor: AuthenticatedUser): void {
    assertStaffOrAbove(actor, 'Insufficient permissions for customer access');
  }

  assertCanDelete(actor: AuthenticatedUser): void {
    assertOwnerOrAdmin(actor, 'Only OWNER or ADMIN can delete customers');
  }
}
