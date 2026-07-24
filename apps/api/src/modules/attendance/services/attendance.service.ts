import { Injectable } from '@nestjs/common';
import type { ResponsePayload } from '../../../common/interfaces/api-response.interface';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { AttendanceQueryDto } from '../dto/attendance-query.dto';
import { AttendanceResponseDto } from '../dto/attendance-response.dto';
import { CheckInDto, CheckOutDto } from '../dto/check-in.dto';
import { toAttendanceResponseDto } from '../mappers/attendance.mapper';
import { AttendanceAccessPolicy } from '../policies/attendance-access.policy';
import { AccessControlService } from './access-control.service';
import { AttendanceRemoteClient } from './attendance-remote.client';
import { AttendanceSearchService } from './attendance-search.service';
import { AttendanceValidationService } from './attendance-validation.service';

/**
 * Dual-mode facade:
 * - ATTENDANCE_SERVICE_URL set → HTTP strangler to attendance-service
 * - unset → local Prisma attendance (dev / e2e)
 */
@Injectable()
export class AttendanceService {
  constructor(
    private readonly accessPolicy: AttendanceAccessPolicy,
    private readonly accessControl: AccessControlService,
    private readonly validation: AttendanceValidationService,
    private readonly searchService: AttendanceSearchService,
    private readonly remote: AttendanceRemoteClient,
  ) {}

  checkIn(
    actor: AuthenticatedUser,
    dto: CheckInDto,
    authHeader?: string,
  ): Promise<AttendanceResponseDto> {
    this.accessPolicy.assertCanOperate(actor);
    if (this.remote.isEnabled()) {
      return this.remote.checkIn(actor, dto, authHeader) as Promise<AttendanceResponseDto>;
    }
    return this.accessControl.checkIn(actor, dto);
  }

  checkOut(
    actor: AuthenticatedUser,
    dto: CheckOutDto,
    authHeader?: string,
  ): Promise<AttendanceResponseDto> {
    this.accessPolicy.assertCanOperate(actor);
    if (this.remote.isEnabled()) {
      return this.remote.checkOut(actor, dto, authHeader) as Promise<AttendanceResponseDto>;
    }
    return this.accessControl.checkOut(actor, dto);
  }

  findMany(
    actor: AuthenticatedUser,
    query: AttendanceQueryDto,
    authHeader?: string,
  ): Promise<ResponsePayload<AttendanceResponseDto[]>> {
    this.accessPolicy.assertCanOperate(actor);
    if (this.remote.isEnabled()) {
      return this.remote.findMany(actor, query, authHeader) as Promise<
        ResponsePayload<AttendanceResponseDto[]>
      >;
    }
    return this.searchService.search(actor.tenantId, query);
  }

  async findOne(
    actor: AuthenticatedUser,
    attendanceId: string,
    authHeader?: string,
  ): Promise<AttendanceResponseDto> {
    this.accessPolicy.assertCanOperate(actor);
    if (this.remote.isEnabled()) {
      return this.remote.findOne(actor, attendanceId, authHeader) as Promise<AttendanceResponseDto>;
    }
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
    authHeader?: string,
  ): Promise<ResponsePayload<AttendanceResponseDto[]>> {
    this.accessPolicy.assertCanOperate(actor);
    if (this.remote.isEnabled()) {
      return this.remote.findForCustomer(
        actor,
        customerId,
        query,
        authHeader,
      ) as Promise<ResponsePayload<AttendanceResponseDto[]>>;
    }
    query.customerId = customerId;
    return this.searchService.search(actor.tenantId, query);
  }

  today(actor: AuthenticatedUser, authHeader?: string) {
    this.accessPolicy.assertCanOperate(actor);
    if (this.remote.isEnabled()) {
      return this.remote.today(actor, authHeader);
    }
    return this.searchService.todaySnapshot(actor.tenantId);
  }
}
