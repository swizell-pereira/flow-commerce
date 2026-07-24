import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CustomerStatus,
  MembershipPlan,
  MembershipPlanStatus,
  Prisma,
  Subscription,
  SubscriptionStatus,
} from '@prisma/client';
import { ErrorCode } from '../../../common/constants/error-codes';
import { utcYear } from '../../../common/utils/date.util';
import { notDeleted } from '../../../common/utils/prisma-query.util';
import { PrismaService } from '../../../database/prisma.service';
import { CustomersRemoteClient } from '../../customers/services/customers-remote.client';
import {
  CUSTOMER_BLOCKING_SUBSCRIPTION_STATUSES,
  PLAN_CAPACITY_STATUSES,
  SUBSCRIPTION_TRANSITIONS,
} from '../constants/subscription.constants';

type DbClient = Prisma.TransactionClient | PrismaService;

@Injectable()
export class SubscriptionValidationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly customersRemote: CustomersRemoteClient,
  ) {}

  async getActiveOrThrow(
    tenantId: string,
    subscriptionId: string,
    db: DbClient = this.prisma,
  ): Promise<Subscription> {
    const subscription = await db.subscription.findFirst({
      where: {
        id: subscriptionId,
        tenantId,
        ...notDeleted(),
      },
    });

    if (!subscription) {
      throw new NotFoundException({
        message: 'Subscription not found',
        errorCode: ErrorCode.SUBSCRIPTION_NOT_FOUND,
      });
    }

    return subscription;
  }

  assertTransition(from: SubscriptionStatus, to: SubscriptionStatus): void {
    const allowed = SUBSCRIPTION_TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) {
      throw new BadRequestException({
        message: `Invalid subscription status transition from ${from} to ${to}`,
        errorCode: ErrorCode.SUBSCRIPTION_INVALID_TRANSITION,
      });
    }
  }

  assertNotCancelled(subscription: Subscription): void {
    if (subscription.status === SubscriptionStatus.CANCELLED) {
      throw new BadRequestException({
        message: 'Cancelled subscriptions cannot be modified',
        errorCode: ErrorCode.SUBSCRIPTION_CANCELLED,
      });
    }
  }

  async assertCustomerEligible(
    tenantId: string,
    customerId: string,
    db: DbClient = this.prisma,
  ): Promise<void> {
    if (this.customersRemote.isEnabled()) {
      const snapshot = await this.customersRemote.snapshot(tenantId, customerId);
      if (snapshot.status !== CustomerStatus.ACTIVE) {
        throw new BadRequestException({
          message: 'Customer must be ACTIVE to create a subscription',
          errorCode: ErrorCode.CUSTOMER_INACTIVE,
        });
      }
    } else {
      const customer = await db.customer.findFirst({
        where: { id: customerId, tenantId, ...notDeleted() },
      });

      if (!customer) {
        throw new NotFoundException({
          message: 'Customer not found',
          errorCode: ErrorCode.CUSTOMER_NOT_FOUND,
        });
      }

      if (customer.status !== CustomerStatus.ACTIVE) {
        throw new BadRequestException({
          message: 'Customer must be ACTIVE to create a subscription',
          errorCode: ErrorCode.CUSTOMER_INACTIVE,
        });
      }
    }

    const blocking = await db.subscription.count({
      where: {
        tenantId,
        customerId,
        status: { in: CUSTOMER_BLOCKING_SUBSCRIPTION_STATUSES },
        ...notDeleted(),
      },
    });

    if (blocking > 0) {
      throw new ConflictException({
        message:
          'Customer already has a PENDING, ACTIVE, or FROZEN subscription',
        errorCode: ErrorCode.SUBSCRIPTION_ALREADY_ACTIVE,
      });
    }
  }

  async getUsablePlanOrThrow(
    tenantId: string,
    planId: string,
    db: DbClient = this.prisma,
  ): Promise<MembershipPlan> {
    const plan = await db.membershipPlan.findFirst({
      where: { id: planId, tenantId, ...notDeleted() },
    });

    if (!plan) {
      throw new NotFoundException({
        message: 'Membership plan not found',
        errorCode: ErrorCode.MEMBERSHIP_PLAN_NOT_FOUND,
      });
    }

    if (plan.status !== MembershipPlanStatus.ACTIVE) {
      throw new BadRequestException({
        message: 'Only ACTIVE membership plans can be used for subscriptions',
        errorCode: ErrorCode.MEMBERSHIP_PLAN_INACTIVE,
      });
    }

    return plan;
  }

  async assertPlanHasCapacity(
    tenantId: string,
    plan: MembershipPlan,
    excludeSubscriptionId?: string,
    db: DbClient = this.prisma,
  ): Promise<void> {
    if (plan.maxActiveMembers == null) {
      return;
    }

    const count = await db.subscription.count({
      where: {
        tenantId,
        membershipPlanId: plan.id,
        status: { in: PLAN_CAPACITY_STATUSES },
        ...notDeleted(),
        ...(excludeSubscriptionId
          ? { NOT: { id: excludeSubscriptionId } }
          : {}),
      },
    });

    if (count >= plan.maxActiveMembers) {
      throw new BadRequestException({
        message: 'Membership plan has reached maxActiveMembers capacity',
        errorCode: ErrorCode.MEMBERSHIP_PLAN_AT_CAPACITY,
      });
    }
  }

  resolveFreezeAllowance(
    subscription: Subscription,
    plan: MembershipPlan,
    today: Date,
    requestedDays: number,
  ): { freezeDaysUsedYear: number; freezeUsageYear: number } {
    if (!plan.freezeAllowed || plan.freezeDaysPerYear <= 0) {
      throw new BadRequestException({
        message: 'Freeze is not allowed for this membership plan',
        errorCode: ErrorCode.SUBSCRIPTION_FREEZE_NOT_ALLOWED,
      });
    }

    const year = utcYear(today);
    const used =
      subscription.freezeUsageYear === year
        ? subscription.freezeDaysUsedYear
        : 0;
    const remaining = plan.freezeDaysPerYear - used;

    if (requestedDays > remaining) {
      throw new BadRequestException({
        message: `Freeze would exceed annual allowance (${remaining} day(s) remaining)`,
        errorCode: ErrorCode.SUBSCRIPTION_FREEZE_LIMIT_EXCEEDED,
      });
    }

    return { freezeDaysUsedYear: used, freezeUsageYear: year };
  }
}
