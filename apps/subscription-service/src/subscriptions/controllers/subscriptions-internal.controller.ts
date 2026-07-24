import {
  Body,
  Controller,
  NotFoundException,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { MembershipPlanStatus, SubscriptionStatus } from '@prisma/client';
import { IsUUID } from 'class-validator';
import { Public } from '@flowcommerce/shared-auth';
import { ErrorCode } from '../../common/constants/error-codes';
import { LIVE_SUBSCRIPTION_STATUSES } from '../../common/constants/live-subscription.constants';
import { InternalApiKeyGuard } from '../../common/guards/internal-api-key.guard';
import { notDeleted } from '../../common/utils/prisma-query.util';
import { PrismaService } from '../../database/prisma.service';

class TenantSubscriptionRequestDto {
  @IsUUID()
  tenantId!: string;

  @IsUUID()
  subscriptionId!: string;
}

class TenantCustomerRequestDto {
  @IsUUID()
  tenantId!: string;

  @IsUUID()
  customerId!: string;
}

class TenantPlanRequestDto {
  @IsUUID()
  tenantId!: string;

  @IsUUID()
  membershipPlanId!: string;
}

/**
 * Internal APIs for other services (payment-service, attendance-service,
 * api monolith) — authenticated via a shared static key, never exposed to
 * end users.
 */
@ApiExcludeController()
@Controller('internal/subscriptions')
@Public()
@UseGuards(InternalApiKeyGuard)
export class SubscriptionsInternalController {
  constructor(private readonly prisma: PrismaService) {}

  /** Money snapshot + denormalized customer fields for payment-service. */
  @Post('snapshot')
  async snapshot(@Body() body: TenantSubscriptionRequestDto) {
    const subscription = await this.prisma.subscription.findFirst({
      where: {
        id: body.subscriptionId,
        tenantId: body.tenantId,
        ...notDeleted(),
      },
    });

    if (!subscription) {
      throw new NotFoundException({
        message: 'Subscription not found',
        errorCode: ErrorCode.SUBSCRIPTION_NOT_FOUND,
      });
    }

    return {
      data: {
        id: subscription.id,
        customerId: subscription.customerId,
        status: subscription.status,
        amountPaid: subscription.amountPaid.toString(),
        planPrice: subscription.planPrice.toString(),
        taxPercentage: Number(subscription.taxPercentage.toString()),
        currency: subscription.currency,
        customer: {
          firstName: subscription.customerFirstName,
          lastName: subscription.customerLastName,
          email: subscription.customerEmail,
        },
      },
    };
  }

  /** Active membership grant for attendance / monolith eligibility. */
  @Post('grant')
  async grant(@Body() body: TenantCustomerRequestDto) {
    const active = await this.prisma.subscription.findFirst({
      where: {
        tenantId: body.tenantId,
        customerId: body.customerId,
        status: SubscriptionStatus.ACTIVE,
        ...notDeleted(),
      },
      include: { membershipPlan: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!active) {
      const frozen = await this.prisma.subscription.findFirst({
        where: {
          tenantId: body.tenantId,
          customerId: body.customerId,
          status: SubscriptionStatus.FROZEN,
          ...notDeleted(),
        },
        select: { id: true },
      });
      if (frozen) {
        return {
          data: {
            allowed: false as const,
            reason: 'SUBSCRIPTION_FROZEN',
            subscriptionId: frozen.id,
          },
        };
      }

      const cancelled = await this.prisma.subscription.findFirst({
        where: {
          tenantId: body.tenantId,
          customerId: body.customerId,
          status: SubscriptionStatus.CANCELLED,
          ...notDeleted(),
        },
        orderBy: { updatedAt: 'desc' },
        select: { id: true },
      });
      if (cancelled) {
        return {
          data: {
            allowed: false as const,
            reason: 'SUBSCRIPTION_CANCELLED',
            subscriptionId: cancelled.id,
          },
        };
      }

      const expired = await this.prisma.subscription.findFirst({
        where: {
          tenantId: body.tenantId,
          customerId: body.customerId,
          status: SubscriptionStatus.EXPIRED,
          ...notDeleted(),
        },
        orderBy: { endDate: 'desc' },
        select: { id: true },
      });
      if (expired) {
        return {
          data: {
            allowed: false as const,
            reason: 'SUBSCRIPTION_EXPIRED',
            subscriptionId: expired.id,
          },
        };
      }

      return {
        data: {
          allowed: false as const,
          reason: 'NO_ACTIVE_SUBSCRIPTION',
        },
      };
    }

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const end = new Date(active.endDate);
    end.setUTCHours(0, 0, 0, 0);
    if (end < today) {
      return {
        data: {
          allowed: false as const,
          reason: 'SUBSCRIPTION_EXPIRED',
          subscriptionId: active.id,
        },
      };
    }

    const plan = active.membershipPlan;
    if (plan.status !== MembershipPlanStatus.ACTIVE || plan.deletedAt) {
      return {
        data: {
          allowed: false as const,
          reason: 'MEMBERSHIP_PLAN_INACTIVE',
          subscriptionId: active.id,
        },
      };
    }

    return {
      data: {
        allowed: true as const,
        subscriptionId: active.id,
        endDate: active.endDate.toISOString(),
        membershipPlanId: active.membershipPlanId,
        membershipPlan: {
          id: plan.id,
          status: plan.status,
          maxVisitsPerDay: plan.maxVisitsPerDay,
          maxActiveMembers: plan.maxActiveMembers,
        },
      },
    };
  }

  /** Blocks customer soft-delete while a live subscription exists. */
  @Post('has-live')
  async hasLive(@Body() body: TenantCustomerRequestDto) {
    const count = await this.prisma.subscription.count({
      where: {
        tenantId: body.tenantId,
        customerId: body.customerId,
        status: { in: LIVE_SUBSCRIPTION_STATUSES },
        ...notDeleted(),
      },
    });

    return { data: { hasLive: count > 0 } };
  }

  /** Live subscription count for a plan — used before plan soft-delete. */
  @Post('count-by-plan')
  async countByPlan(@Body() body: TenantPlanRequestDto) {
    const count = await this.prisma.subscription.count({
      where: {
        tenantId: body.tenantId,
        membershipPlanId: body.membershipPlanId,
        status: { in: LIVE_SUBSCRIPTION_STATUSES },
        ...notDeleted(),
      },
    });

    return { data: { count } };
  }
}
