import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccessDenialReason,
  AccessStatus,
  Attendance,
  Customer,
  CustomerStatus,
  MembershipPlan,
  MembershipPlanStatus,
  Prisma,
  Subscription,
  SubscriptionStatus,
} from '@prisma/client';
import { ErrorCode } from '../../../common/constants/error-codes';
import {
  endOfUtcDayExclusive,
  startOfUtcDay,
} from '../../../common/utils/date.util';
import { notDeleted } from '../../../common/utils/prisma-query.util';
import { PrismaService } from '../../../database/prisma.service';
import { CustomersRemoteClient } from '../../customers/services/customers-remote.client';
import { SubscriptionsRemoteClient } from '../../subscriptions/services/subscriptions-remote.client';

type DbClient = Prisma.TransactionClient | PrismaService;

export type AccessEvaluation =
  | {
      allowed: true;
      customer: Customer;
      subscription: Subscription & { membershipPlan: MembershipPlan };
    }
  | {
      allowed: false;
      reason: AccessDenialReason;
      customer: Customer;
      subscriptionId: string | null;
    };

@Injectable()
export class AttendanceValidationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptionsRemote: SubscriptionsRemoteClient,
    private readonly customersRemote: CustomersRemoteClient,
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
        errorCode: ErrorCode.ATTENDANCE_NOT_FOUND,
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
    const customer = await this.resolveCustomer(tenantId, customerId, db);

    if (customer.status !== CustomerStatus.ACTIVE) {
      return {
        allowed: false,
        reason: AccessDenialReason.CUSTOMER_INACTIVE,
        customer,
        subscriptionId: null,
      };
    }

    const open = await this.findOpenCheckIn(tenantId, customerId, db);
    if (open) {
      return {
        allowed: false,
        reason: AccessDenialReason.ALREADY_CHECKED_IN,
        customer,
        subscriptionId: open.subscriptionId,
      };
    }

    const subscriptionEval = await this.evaluateSubscriptionEligibility(
      tenantId,
      customerId,
      customer,
      db,
    );
    if (!subscriptionEval.allowed) {
      return subscriptionEval;
    }

    const { subscription } = subscriptionEval;
    const plan = subscription.membershipPlan;
    const today = startOfUtcDay(new Date());

    if (plan.maxVisitsPerDay != null) {
      const dayStart = today;
      const dayEnd = endOfUtcDayExclusive(today);
      const visitsToday = await db.attendance.count({
        where: {
          tenantId,
          customerId,
          accessStatus: AccessStatus.ALLOWED,
          checkInTime: { gte: dayStart, lt: dayEnd },
        },
      });
      if (visitsToday >= plan.maxVisitsPerDay) {
        return {
          allowed: false,
          reason: AccessDenialReason.VISIT_LIMIT_REACHED,
          customer,
          subscriptionId: subscription.id,
        };
      }
    }

    if (plan.maxActiveMembers != null) {
      const planInside = await db.attendance.count({
        where: {
          tenantId,
          accessStatus: AccessStatus.ALLOWED,
          checkOutTime: null,
          subscription: { membershipPlanId: plan.id, ...notDeleted() },
        },
      });
      if (planInside >= plan.maxActiveMembers) {
        return {
          allowed: false,
          reason: AccessDenialReason.PLAN_CAPACITY_REACHED,
          customer,
          subscriptionId: subscription.id,
        };
      }
    }

    return { allowed: true, customer, subscription };
  }

  /**
   * Subscription/customer eligibility only (no open-visit / visit-count rules).
   * Used by attendance-service via internal HTTP.
   */
  async evaluateSubscriptionEligibility(
    tenantId: string,
    customerId: string,
    customer?: Customer,
    db: DbClient = this.prisma,
  ): Promise<AccessEvaluation> {
    const resolvedCustomer =
      customer ?? (await this.resolveCustomer(tenantId, customerId, db));

    if (resolvedCustomer.status !== CustomerStatus.ACTIVE) {
      return {
        allowed: false,
        reason: AccessDenialReason.CUSTOMER_INACTIVE,
        customer: resolvedCustomer,
        subscriptionId: null,
      };
    }

    if (this.subscriptionsRemote.isEnabled()) {
      return this.evaluateSubscriptionEligibilityViaRemote(
        tenantId,
        customerId,
        resolvedCustomer,
      );
    }

    const activeSubs = await db.subscription.findMany({
      where: {
        tenantId,
        customerId,
        status: SubscriptionStatus.ACTIVE,
        ...notDeleted(),
      },
      include: { membershipPlan: true },
      take: 2,
    });

    if (activeSubs.length === 0) {
      const frozen = await db.subscription.findFirst({
        where: {
          tenantId,
          customerId,
          status: SubscriptionStatus.FROZEN,
          ...notDeleted(),
        },
      });
      if (frozen) {
        return {
          allowed: false,
          reason: AccessDenialReason.SUBSCRIPTION_FROZEN,
          customer: resolvedCustomer,
          subscriptionId: frozen.id,
        };
      }

      const cancelled = await db.subscription.findFirst({
        where: {
          tenantId,
          customerId,
          status: SubscriptionStatus.CANCELLED,
          ...notDeleted(),
        },
        orderBy: { updatedAt: 'desc' },
      });
      if (cancelled) {
        return {
          allowed: false,
          reason: AccessDenialReason.SUBSCRIPTION_CANCELLED,
          customer: resolvedCustomer,
          subscriptionId: cancelled.id,
        };
      }

      const expired = await db.subscription.findFirst({
        where: {
          tenantId,
          customerId,
          status: SubscriptionStatus.EXPIRED,
          ...notDeleted(),
        },
        orderBy: { endDate: 'desc' },
      });
      if (expired) {
        return {
          allowed: false,
          reason: AccessDenialReason.SUBSCRIPTION_EXPIRED,
          customer: resolvedCustomer,
          subscriptionId: expired.id,
        };
      }

      return {
        allowed: false,
        reason: AccessDenialReason.NO_ACTIVE_SUBSCRIPTION,
        customer: resolvedCustomer,
        subscriptionId: null,
      };
    }

    const subscription = activeSubs[0];
    const today = startOfUtcDay(new Date());

    if (startOfUtcDay(subscription.endDate) < today) {
      return {
        allowed: false,
        reason: AccessDenialReason.SUBSCRIPTION_EXPIRED,
        customer: resolvedCustomer,
        subscriptionId: subscription.id,
      };
    }

    if (
      subscription.membershipPlan.status !== MembershipPlanStatus.ACTIVE ||
      subscription.membershipPlan.deletedAt
    ) {
      return {
        allowed: false,
        reason: AccessDenialReason.PLAN_INACTIVE,
        customer: resolvedCustomer,
        subscriptionId: subscription.id,
      };
    }

    return {
      allowed: true,
      customer: resolvedCustomer,
      subscription,
    };
  }

  /**
   * Eligibility via subscription-service's `grant` API when subscriptions
   * are stranglered out.
   */
  private async evaluateSubscriptionEligibilityViaRemote(
    tenantId: string,
    customerId: string,
    customer: Customer,
  ): Promise<AccessEvaluation> {
    const grant = await this.subscriptionsRemote.grant(tenantId, customerId);

    if (!grant.allowed) {
      const reasonMap: Record<string, AccessDenialReason> = {
        MEMBERSHIP_PLAN_INACTIVE: AccessDenialReason.PLAN_INACTIVE,
        SUBSCRIPTION_FROZEN: AccessDenialReason.SUBSCRIPTION_FROZEN,
        SUBSCRIPTION_CANCELLED: AccessDenialReason.SUBSCRIPTION_CANCELLED,
        SUBSCRIPTION_EXPIRED: AccessDenialReason.SUBSCRIPTION_EXPIRED,
        NO_ACTIVE_SUBSCRIPTION: AccessDenialReason.NO_ACTIVE_SUBSCRIPTION,
      };
      return {
        allowed: false,
        reason: reasonMap[grant.reason] ?? AccessDenialReason.NO_ACTIVE_SUBSCRIPTION,
        customer,
        subscriptionId: grant.subscriptionId ?? null,
      };
    }

    const today = startOfUtcDay(new Date());
    const endDate = new Date(grant.endDate);
    if (startOfUtcDay(endDate) < today) {
      return {
        allowed: false,
        reason: AccessDenialReason.SUBSCRIPTION_EXPIRED,
        customer,
        subscriptionId: grant.subscriptionId,
      };
    }

    const subscription = {
      id: grant.subscriptionId,
      tenantId,
      customerId,
      membershipPlanId: grant.membershipPlanId,
      endDate,
      membershipPlan: {
        id: grant.membershipPlan.id,
        status: grant.membershipPlan.status,
        maxVisitsPerDay: grant.membershipPlan.maxVisitsPerDay,
        maxActiveMembers: grant.membershipPlan.maxActiveMembers,
        deletedAt: null,
      },
    } as unknown as Subscription & { membershipPlan: MembershipPlan };

    return { allowed: true, customer, subscription };
  }

  private async resolveCustomer(
    tenantId: string,
    customerId: string,
    db: DbClient = this.prisma,
  ): Promise<Customer> {
    if (this.customersRemote.isEnabled()) {
      const snapshot = await this.customersRemote.snapshot(tenantId, customerId);
      return {
        id: snapshot.id,
        tenantId,
        firstName: snapshot.firstName,
        lastName: snapshot.lastName,
        email: snapshot.email,
        status: snapshot.status as CustomerStatus,
      } as Customer;
    }

    const customer = await db.customer.findFirst({
      where: { id: customerId, tenantId, ...notDeleted() },
    });
    if (!customer) {
      throw new NotFoundException({
        message: 'Customer not found',
        errorCode: ErrorCode.CUSTOMER_NOT_FOUND,
      });
    }
    return customer;
  }
}
