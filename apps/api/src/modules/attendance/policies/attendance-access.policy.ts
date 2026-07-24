import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { assertStaffOrAbove } from '../../../common/utils/role-access.util';

@Injectable()
export class AttendanceAccessPolicy {
  assertCanOperate(actor: AuthenticatedUser): void {
    assertStaffOrAbove(actor, 'Insufficient permissions for attendance');
  }
}
