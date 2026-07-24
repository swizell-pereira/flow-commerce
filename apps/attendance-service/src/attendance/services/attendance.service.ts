import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import { AttendanceQueryDto } from '../dto/attendance-query.dto';
import { CheckInDto, CheckOutDto } from '../dto/check-in.dto';
import { toAttendanceResponseDto } from '../mappers/attendance.mapper';
import { AttendanceAccessPolicy } from '../policies/attendance-access.policy';
import { AccessControlService } from './access-control.service';
import { AttendanceSearchService } from './attendance-search.service';
import { AttendanceValidationService } from './attendance-validation.service';

@Injectable()
export class AttendanceService {
  constructor(
    private readonly accessPolicy: AttendanceAccessPolicy,
    private readonly accessControl: AccessControlService,
    private readonly validation: AttendanceValidationService,
    private readonly searchService: AttendanceSearchService,
  ) {}

  checkIn(actor: AuthenticatedUser, dto: CheckInDto) {
    this.accessPolicy.assertCanOperate(actor);
    return this.accessControl.checkIn(actor, dto);
  }

  checkOut(actor: AuthenticatedUser, dto: CheckOutDto) {
    this.accessPolicy.assertCanOperate(actor);
    return this.accessControl.checkOut(actor, dto);
  }

  findMany(actor: AuthenticatedUser, query: AttendanceQueryDto) {
    this.accessPolicy.assertCanOperate(actor);
    return this.searchService.search(actor.tenantId, query);
  }

  async findOne(actor: AuthenticatedUser, attendanceId: string) {
    this.accessPolicy.assertCanOperate(actor);
    const row = await this.validation.getAttendanceOrThrow(
      actor.tenantId,
      attendanceId,
    );
    return toAttendanceResponseDto(row);
  }

  findForCustomer(
    actor: AuthenticatedUser,
    customerId: string,
    query: AttendanceQueryDto,
  ) {
    this.accessPolicy.assertCanOperate(actor);
    query.customerId = customerId;
    return this.searchService.search(actor.tenantId, query);
  }

  today(actor: AuthenticatedUser) {
    this.accessPolicy.assertCanOperate(actor);
    return this.searchService.todaySnapshot(actor.tenantId);
  }
}
