import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AccessDenialReason,
  AccessStatus,
  Attendance,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { EligibilityClient } from '../../eligibility/eligibility.client';
import {
  EligibilityCustomer,
  EligibilitySubscription,
} from '../../eligibility/eligibility.types';
import { endOfUtcDayExclusive, startOfUtcDay } from '../utils/date.util';

type DbClient = Prisma.TransactionClient | PrismaService;

export type AccessEvaluation =
  | {
      allowed: true;
      customer: EligibilityCustomer;
      subscription: EligibilitySubscription;
    }
  | {
      allowed: false;
      reason: AccessDenialReason;
      customer: EligibilityCustomer;
      subscriptionId: string | null;
      subscription?: EligibilitySubscription | null;
    };

@Injectable()
export class AttendanceValidationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eligibility: EligibilityClient,
  ) {}

  async getAttendanceOrThrow(
    tenantId: string,
    attendanceId: string,
  ): Promise<Attendance> {
    const row = await this.prisma.attendance.findFirst({
      where: { id: attendanceId, tenantId },
    });
    if (!row) {
      throw new NotFoundException({
        message: 'Attendance record not found',
        errorCode: 'ATTENDANCE_NOT_FOUND',
      });
    }
    return row;
  }

  async findOpenCheckIn(
    tenantId: string,
    customerId: string,
    db: DbClient = this.prisma,
  ): Promise<Attendance | null> {
    return db.attendance.findFirst({
      where: {
        tenantId,
        customerId,
        accessStatus: AccessStatus.ALLOWED,
        checkOutTime: null,
      },
      orderBy: { checkInTime: 'desc' },
    });
  }

  async evaluateCheckInAccess(
    tenantId: string,
    customerId: string,
    db: DbClient = this.prisma,
  ): Promise<AccessEvaluation> {
    const open = await this.findOpenCheckIn(tenantId, customerId, db);

    const remote = await this.eligibility.evaluateSubscriptionAccess(
      tenantId,
      customerId,
    );

    if (open) {
      return {
        allowed: false,
        reason: AccessDenialReason.ALREADY_CHECKED_IN,
        customer: remote.customer,
        subscriptionId: open.subscriptionId,
        subscription: remote.allowed ? remote.subscription : null,
      };
    }

    if (!remote.allowed) {
      return {
        allowed: false,
        reason: remote.reason as AccessDenialReason,
        customer: remote.customer,
        subscriptionId: remote.subscriptionId,
      };
    }

    const { customer, subscription } = remote;
    const plan = subscription.membershipPlan;
    const today = startOfUtcDay(new Date());

    if (plan.maxVisitsPerDay != null) {
      const visitsToday = await db.attendance.count({
        where: {
          tenantId,
          customerId,
          accessStatus: AccessStatus.ALLOWED,
          checkInTime: { gte: today, lt: endOfUtcDayExclusive(today) },
        },
      });
      if (visitsToday >= plan.maxVisitsPerDay) {
        return {
          allowed: false,
          reason: AccessDenialReason.VISIT_LIMIT_REACHED,
          customer,
          subscriptionId: subscription.id,
          subscription,
        };
      }
    }

    if (plan.maxActiveMembers != null) {
      const planInside = await db.attendance.count({
        where: {
          tenantId,
          membershipPlanId: plan.id,
          accessStatus: AccessStatus.ALLOWED,
          checkOutTime: null,
        },
      });
      if (planInside >= plan.maxActiveMembers) {
        return {
          allowed: false,
          reason: AccessDenialReason.PLAN_CAPACITY_REACHED,
          customer,
          subscriptionId: subscription.id,
          subscription,
        };
      }
    }

    return { allowed: true, customer, subscription };
  }
}
