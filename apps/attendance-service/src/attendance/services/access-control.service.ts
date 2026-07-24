import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  AccessDenialReason,
  AccessStatus,
  AttendanceEventType,
} from '@prisma/client';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import { PrismaService } from '../../database/prisma.service';
import {
  DomainEventBus,
  DOMAIN_EVENTS,
} from '../../messaging/domain-event.bus';
import { CheckInDto, CheckOutDto } from '../dto/check-in.dto';
import { AttendanceResponseDto } from '../dto/attendance-response.dto';
import { toAttendanceResponseDto } from '../mappers/attendance.mapper';
import { AttendanceValidationService } from './attendance-validation.service';

@Injectable()
export class AccessControlService {
  private readonly logger = new Logger(AccessControlService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly validation: AttendanceValidationService,
    private readonly events: DomainEventBus,
  ) {}

  async checkIn(
    actor: AuthenticatedUser,
    dto: CheckInDto,
  ): Promise<AttendanceResponseDto> {
    const evaluation = await this.validation.evaluateCheckInAccess(
      actor.tenantId,
      dto.customerId,
    );

    if (!evaluation.allowed) {
      const denied = await this.prisma.$transaction(async (tx) => {
        const row = await tx.attendance.create({
          data: {
            tenantId: actor.tenantId,
            customerId: dto.customerId,
            subscriptionId: evaluation.subscriptionId,
            membershipPlanId: evaluation.subscription?.membershipPlanId ?? null,
            customerFirstName: evaluation.customer.firstName,
            customerLastName: evaluation.customer.lastName,
            customerEmail: evaluation.customer.email,
            checkInTime: new Date(),
            accessStatus: AccessStatus.DENIED,
            denialReason: evaluation.reason,
            attendedBy: actor.id,
            notes: dto.notes?.trim() || null,
            createdBy: actor.id,
            updatedBy: actor.id,
          },
        });

        await tx.attendanceEvent.create({
          data: {
            tenantId: actor.tenantId,
            attendanceId: row.id,
            eventType: AttendanceEventType.ACCESS_DENIED,
            metadata: { reason: evaluation.reason },
            createdBy: actor.id,
          },
        });

        return row;
      });

      this.logger.warn(
        `Access denied customerId=${dto.customerId} reason=${evaluation.reason} tenantId=${actor.tenantId}`,
      );

      await this.events.publish(
        DOMAIN_EVENTS.ATTENDANCE_DENIED,
        actor.tenantId,
        {
          attendanceId: denied.id,
          customerId: dto.customerId,
          checkInTime: denied.checkInTime.toISOString(),
          reason: evaluation.reason,
        },
      );

      throw new BadRequestException({
        message: `Access denied: ${evaluation.reason}`,
        errorCode: 'ATTENDANCE_ACCESS_DENIED',
        denialReason: evaluation.reason,
        data: toAttendanceResponseDto(denied),
      });
    }

    const allowed = await this.prisma.$transaction(async (tx) => {
      const open = await this.validation.findOpenCheckIn(
        actor.tenantId,
        dto.customerId,
        tx,
      );
      if (open) {
        const denied = await tx.attendance.create({
          data: {
            tenantId: actor.tenantId,
            customerId: dto.customerId,
            subscriptionId: open.subscriptionId,
            membershipPlanId: open.membershipPlanId,
            customerFirstName: evaluation.customer.firstName,
            customerLastName: evaluation.customer.lastName,
            customerEmail: evaluation.customer.email,
            checkInTime: new Date(),
            accessStatus: AccessStatus.DENIED,
            denialReason: AccessDenialReason.ALREADY_CHECKED_IN,
            attendedBy: actor.id,
            notes: dto.notes?.trim() || null,
            createdBy: actor.id,
            updatedBy: actor.id,
          },
        });
        await tx.attendanceEvent.create({
          data: {
            tenantId: actor.tenantId,
            attendanceId: denied.id,
            eventType: AttendanceEventType.ACCESS_DENIED,
            metadata: { reason: AccessDenialReason.ALREADY_CHECKED_IN },
            createdBy: actor.id,
          },
        });
        throw new BadRequestException({
          message: 'Access denied: ALREADY_CHECKED_IN',
          errorCode: 'ATTENDANCE_ALREADY_CHECKED_IN',
          denialReason: AccessDenialReason.ALREADY_CHECKED_IN,
          data: toAttendanceResponseDto(denied),
        });
      }

      const row = await tx.attendance.create({
        data: {
          tenantId: actor.tenantId,
          customerId: dto.customerId,
          subscriptionId: evaluation.subscription.id,
          membershipPlanId: evaluation.subscription.membershipPlanId,
          customerFirstName: evaluation.customer.firstName,
          customerLastName: evaluation.customer.lastName,
          customerEmail: evaluation.customer.email,
          checkInTime: new Date(),
          accessStatus: AccessStatus.ALLOWED,
          attendedBy: actor.id,
          notes: dto.notes?.trim() || null,
          createdBy: actor.id,
          updatedBy: actor.id,
        },
      });

      await tx.attendanceEvent.create({
        data: {
          tenantId: actor.tenantId,
          attendanceId: row.id,
          eventType: AttendanceEventType.CUSTOMER_CHECKED_IN,
          metadata: { subscriptionId: evaluation.subscription.id },
          createdBy: actor.id,
        },
      });

      return row;
    });

    this.logger.log(
      `Check-in allowed attendanceId=${allowed.id} customerId=${dto.customerId} tenantId=${actor.tenantId}`,
    );

    await this.events.publish(
      DOMAIN_EVENTS.ATTENDANCE_CHECKED_IN,
      actor.tenantId,
      {
        attendanceId: allowed.id,
        customerId: dto.customerId,
        checkInTime: allowed.checkInTime.toISOString(),
        subscriptionId: allowed.subscriptionId,
      },
    );

    return toAttendanceResponseDto(allowed);
  }

  async checkOut(
    actor: AuthenticatedUser,
    dto: CheckOutDto,
  ): Promise<AttendanceResponseDto> {
    const result = await this.prisma.$transaction(async (tx) => {
      const open = await this.validation.findOpenCheckIn(
        actor.tenantId,
        dto.customerId,
        tx,
      );

      if (!open) {
        throw new BadRequestException({
          message: 'Customer is not checked in',
          errorCode: 'ATTENDANCE_NOT_CHECKED_IN',
          denialReason: AccessDenialReason.NOT_CHECKED_IN,
        });
      }

      if (open.checkOutTime) {
        throw new BadRequestException({
          message: 'Visit already checked out',
          errorCode: 'ATTENDANCE_ALREADY_CHECKED_OUT',
          denialReason: AccessDenialReason.ALREADY_CHECKED_OUT,
        });
      }

      const updated = await tx.attendance.update({
        where: { id: open.id },
        data: {
          checkOutTime: new Date(),
          notes: dto.notes?.trim()
            ? [open.notes, dto.notes.trim()].filter(Boolean).join(' | ')
            : open.notes,
          updatedBy: actor.id,
        },
      });

      await tx.attendanceEvent.create({
        data: {
          tenantId: actor.tenantId,
          attendanceId: updated.id,
          eventType: AttendanceEventType.CUSTOMER_CHECKED_OUT,
          createdBy: actor.id,
        },
      });

      return updated;
    });

    this.logger.log(
      `Check-out attendanceId=${result.id} customerId=${dto.customerId} tenantId=${actor.tenantId}`,
    );

    const durationMinutes =
      result.checkOutTime && result.checkInTime
        ? Math.max(
            0,
            Math.round(
              (result.checkOutTime.getTime() - result.checkInTime.getTime()) /
                60000,
            ),
          )
        : null;

    await this.events.publish(
      DOMAIN_EVENTS.ATTENDANCE_CHECKED_OUT,
      actor.tenantId,
      {
        attendanceId: result.id,
        customerId: dto.customerId,
        checkOutTime: result.checkOutTime?.toISOString(),
        durationMinutes,
      },
    );

    return toAttendanceResponseDto(result);
  }
}
