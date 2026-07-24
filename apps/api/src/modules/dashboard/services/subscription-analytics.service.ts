import { Injectable } from '@nestjs/common';
import {
  SubscriptionLifecycleEventType,
  SubscriptionStatus,
} from '@prisma/client';
import { notDeleted } from '../../../common/utils/prisma-query.util';
import { PrismaService } from '../../../database/prisma.service';
import { DashboardRangeQueryDto } from '../dto/dashboard-range-query.dto';
import { parseDashboardRange } from '../utils/parse-dashboard-range.util';

export interface SubscriptionAnalytics {
  range: { start: string; endExclusive: string; preset: string };
  timezone: string;
  active: number;
  pending: number;
  frozen: number;
  cancelled: number;
  expired: number;
  planDistribution: Array<{
    membershipPlanId: string;
    name: string;
    count: number;
  }>;
  renewalRate: number;
  cancellationRate: number;
  renewalsInRange: number;
  cancellationsInRange: number;
  activationsInRange: number;
}

@Injectable()
export class SubscriptionAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSubscriptions(
    tenantId: string,
    timeZone: string,
    query: DashboardRangeQueryDto,
  ): Promise<SubscriptionAnalytics> {
    const range = parseDashboardRange(timeZone, query);

    const [
      active,
      pending,
      frozen,
      cancelled,
      expired,
      planGroups,
      renewalsInRange,
      cancellationsInRange,
      activationsInRange,
    ] = await Promise.all([
      this.prisma.subscription.count({
        where: {
          tenantId,
          status: SubscriptionStatus.ACTIVE,
          ...notDeleted(),
        },
      }),
      this.prisma.subscription.count({
        where: {
          tenantId,
          status: SubscriptionStatus.PENDING,
          ...notDeleted(),
        },
      }),
      this.prisma.subscription.count({
        where: {
          tenantId,
          status: SubscriptionStatus.FROZEN,
          ...notDeleted(),
        },
      }),
      this.prisma.subscription.count({
        where: {
          tenantId,
          status: SubscriptionStatus.CANCELLED,
          ...notDeleted(),
        },
      }),
      this.prisma.subscription.count({
        where: {
          tenantId,
          status: SubscriptionStatus.EXPIRED,
          ...notDeleted(),
        },
      }),
      this.prisma.subscription.groupBy({
        by: ['membershipPlanId'],
        where: {
          tenantId,
          status: {
            in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.FROZEN],
          },
          ...notDeleted(),
        },
        _count: { membershipPlanId: true },
        orderBy: { _count: { membershipPlanId: 'desc' } },
      }),
      this.prisma.subscriptionLifecycleEvent.count({
        where: {
          tenantId,
          eventType: SubscriptionLifecycleEventType.RENEWED,
          createdAt: { gte: range.start, lt: range.endExclusive },
        },
      }),
      this.prisma.subscriptionLifecycleEvent.count({
        where: {
          tenantId,
          eventType: SubscriptionLifecycleEventType.CANCELLED,
          createdAt: { gte: range.start, lt: range.endExclusive },
        },
      }),
      this.prisma.subscriptionLifecycleEvent.count({
        where: {
          tenantId,
          eventType: {
            in: [
              SubscriptionLifecycleEventType.CREATED,
              SubscriptionLifecycleEventType.ACTIVATED,
            ],
          },
          createdAt: { gte: range.start, lt: range.endExclusive },
        },
      }),
    ]);

    const planIds = planGroups.map((g) => g.membershipPlanId);
    const plans = planIds.length
      ? await this.prisma.membershipPlan.findMany({
          where: { tenantId, id: { in: planIds } },
          select: { id: true, name: true },
        })
      : [];
    const planName = new Map(plans.map((p) => [p.id, p.name]));

    const cohort = activationsInRange + renewalsInRange;
    const renewalRate =
      cohort > 0
        ? Math.round((renewalsInRange / cohort) * 10000) / 100
        : 0;
    const cancellationRate =
      cohort > 0
        ? Math.round((cancellationsInRange / cohort) * 10000) / 100
        : 0;

    return {
      range: {
        start: range.start.toISOString(),
        endExclusive: range.endExclusive.toISOString(),
        preset: range.preset,
      },
      timezone: timeZone,
      active,
      pending,
      frozen,
      cancelled,
      expired,
      planDistribution: planGroups.map((g) => ({
        membershipPlanId: g.membershipPlanId,
        name: planName.get(g.membershipPlanId) ?? 'Unknown',
        count: g._count.membershipPlanId,
      })),
      renewalRate,
      cancellationRate,
      renewalsInRange,
      cancellationsInRange,
      activationsInRange,
    };
  }
}
