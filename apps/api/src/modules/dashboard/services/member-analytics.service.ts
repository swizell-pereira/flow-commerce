import { Injectable } from '@nestjs/common';
import {
  CustomerStatus,
  SubscriptionStatus,
} from '@prisma/client';
import { notDeleted } from '../../../common/utils/prisma-query.util';
import {
  addCalendarDays,
  getZonedYmd,
  zonedDayBounds,
  zonedLocalMidnight,
} from '../../../common/utils/timezone.util';
import { PrismaService } from '../../../database/prisma.service';
import { DashboardRangeQueryDto } from '../dto/dashboard-range-query.dto';
import { parseDashboardRange } from '../utils/parse-dashboard-range.util';

export interface MemberAnalytics {
  range: { start: string; endExclusive: string; preset: string };
  timezone: string;
  newCustomers: number;
  churnedCustomers: number;
  activeMembers: number;
  inactiveMembers: number;
  expiringIn7Days: number;
  expiringIn30Days: number;
  renewalsDueIn7Days: number;
  renewalsDueIn30Days: number;
  topMembershipPlans: Array<{
    membershipPlanId: string;
    name: string;
    activeSubscriptions: number;
  }>;
}

@Injectable()
export class MemberAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getMembers(
    tenantId: string,
    timeZone: string,
    query: DashboardRangeQueryDto,
  ): Promise<MemberAnalytics> {
    const range = parseDashboardRange(timeZone, query);
    const now = new Date();
    const today = zonedDayBounds(timeZone, now);
    const in7 = addCalendarDays(getZonedYmd(now, timeZone), 7);
    const in30 = addCalendarDays(getZonedYmd(now, timeZone), 30);
    const end7 = zonedLocalMidnight(timeZone, in7.year, in7.month, in7.day);
    const end30 = zonedLocalMidnight(timeZone, in30.year, in30.month, in30.day);

    const [
      newCustomers,
      activeMembers,
      inactiveMembers,
      expiringIn7Days,
      expiringIn30Days,
      renewalsDueIn7Days,
      renewalsDueIn30Days,
      cancelledInRange,
      planGroups,
    ] = await Promise.all([
      this.prisma.customer.count({
        where: {
          tenantId,
          createdAt: { gte: range.start, lt: range.endExclusive },
          ...notDeleted(),
        },
      }),
      this.prisma.customer.count({
        where: {
          tenantId,
          status: CustomerStatus.ACTIVE,
          ...notDeleted(),
        },
      }),
      this.prisma.customer.count({
        where: {
          tenantId,
          status: CustomerStatus.INACTIVE,
          ...notDeleted(),
        },
      }),
      this.prisma.subscription.count({
        where: {
          tenantId,
          status: SubscriptionStatus.ACTIVE,
          endDate: { gte: today.start, lt: end7 },
          ...notDeleted(),
        },
      }),
      this.prisma.subscription.count({
        where: {
          tenantId,
          status: SubscriptionStatus.ACTIVE,
          endDate: { gte: today.start, lt: end30 },
          ...notDeleted(),
        },
      }),
      this.prisma.subscription.count({
        where: {
          tenantId,
          status: SubscriptionStatus.ACTIVE,
          autoRenew: true,
          endDate: { gte: today.start, lt: end7 },
          ...notDeleted(),
        },
      }),
      this.prisma.subscription.count({
        where: {
          tenantId,
          status: SubscriptionStatus.ACTIVE,
          autoRenew: true,
          endDate: { gte: today.start, lt: end30 },
          ...notDeleted(),
        },
      }),
      this.prisma.subscription.findMany({
        where: {
          tenantId,
          status: SubscriptionStatus.CANCELLED,
          cancelledAt: { gte: range.start, lt: range.endExclusive },
          ...notDeleted(),
        },
        select: { customerId: true },
        distinct: ['customerId'],
      }),
      this.prisma.subscription.groupBy({
        by: ['membershipPlanId'],
        where: {
          tenantId,
          status: SubscriptionStatus.ACTIVE,
          ...notDeleted(),
        },
        _count: { membershipPlanId: true },
        orderBy: { _count: { membershipPlanId: 'desc' } },
        take: 5,
      }),
    ]);

    // Churned: cancelled in range and currently has no ACTIVE/FROZEN/PENDING sub
    let churnedCustomers = 0;
    if (cancelledInRange.length > 0) {
      const customerIds = cancelledInRange.map((c) => c.customerId);
      const stillLive = await this.prisma.subscription.findMany({
        where: {
          tenantId,
          customerId: { in: customerIds },
          status: {
            in: [
              SubscriptionStatus.ACTIVE,
              SubscriptionStatus.FROZEN,
              SubscriptionStatus.PENDING,
            ],
          },
          ...notDeleted(),
        },
        select: { customerId: true },
        distinct: ['customerId'],
      });
      const liveSet = new Set(stillLive.map((s) => s.customerId));
      churnedCustomers = customerIds.filter((id) => !liveSet.has(id)).length;
    }

    const planIds = planGroups.map((g) => g.membershipPlanId);
    const plans = planIds.length
      ? await this.prisma.membershipPlan.findMany({
          where: { tenantId, id: { in: planIds } },
          select: { id: true, name: true },
        })
      : [];
    const planName = new Map(plans.map((p) => [p.id, p.name]));

    return {
      range: {
        start: range.start.toISOString(),
        endExclusive: range.endExclusive.toISOString(),
        preset: range.preset,
      },
      timezone: timeZone,
      newCustomers,
      churnedCustomers,
      activeMembers,
      inactiveMembers,
      expiringIn7Days,
      expiringIn30Days,
      renewalsDueIn7Days,
      renewalsDueIn30Days,
      topMembershipPlans: planGroups.map((g) => ({
        membershipPlanId: g.membershipPlanId,
        name: planName.get(g.membershipPlanId) ?? 'Unknown',
        activeSubscriptions: g._count.membershipPlanId,
      })),
    };
  }
}
