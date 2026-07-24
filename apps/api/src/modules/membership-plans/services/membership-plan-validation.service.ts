import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MembershipPlan,
  MembershipPlanStatus,
} from '@prisma/client';
import { ErrorCode } from '../../../common/constants/error-codes';
import { LIVE_SUBSCRIPTION_STATUSES } from '../../../common/constants/live-subscription.constants';
import { notDeleted } from '../../../common/utils/prisma-query.util';
import { PrismaService } from '../../../database/prisma.service';

@Injectable()
export class MembershipPlanValidationService {
  constructor(private readonly prisma: PrismaService) {}

  async assertNameAvailable(
    tenantId: string,
    name: string,
    excludePlanId?: string,
  ): Promise<void> {
    const existing = await this.prisma.membershipPlan.findFirst({
      where: {
        tenantId,
        name: name.trim(),
        ...notDeleted(),
        ...(excludePlanId ? { NOT: { id: excludePlanId } } : {}),
      },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException({
        message: 'Membership plan name already exists for this tenant',
        errorCode: ErrorCode.MEMBERSHIP_PLAN_ALREADY_EXISTS,
      });
    }
  }

  async getActiveOrThrow(
    tenantId: string,
    planId: string,
  ): Promise<MembershipPlan> {
    const plan = await this.prisma.membershipPlan.findFirst({
      where: {
        id: planId,
        tenantId,
        ...notDeleted(),
      },
    });

    if (!plan) {
      throw new NotFoundException({
        message: 'Membership plan not found',
        errorCode: ErrorCode.MEMBERSHIP_PLAN_NOT_FOUND,
      });
    }

    return plan;
  }

  async assertCanSoftDelete(tenantId: string, planId: string): Promise<void> {
    const liveSubscriptions = await this.prisma.subscription.count({
      where: {
        tenantId,
        membershipPlanId: planId,
        status: { in: LIVE_SUBSCRIPTION_STATUSES },
        ...notDeleted(),
      },
    });

    if (liveSubscriptions > 0) {
      throw new BadRequestException({
        message: 'Membership plan has active subscriptions and cannot be deleted',
        errorCode: ErrorCode.MEMBERSHIP_PLAN_IN_USE,
      });
    }
  }

  assertPlanUsableForSubscription(plan: MembershipPlan): void {
    if (plan.status !== MembershipPlanStatus.ACTIVE || plan.deletedAt) {
      throw new BadRequestException({
        message: 'Only ACTIVE membership plans can be used for subscriptions',
        errorCode: ErrorCode.MEMBERSHIP_PLAN_INACTIVE,
      });
    }
  }
}
