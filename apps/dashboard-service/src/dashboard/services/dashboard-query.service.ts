import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { DashboardRangeQueryDto } from '../dto/dashboard-range-query.dto';
import { parseDashboardRange } from '../utils/parse-dashboard-range.util';
import {
  addCalendarDays,
  getZonedYmd,
  resolveAnalyticsRange,
  zonedDayBounds,
  zonedLocalMidnight,
  zonedMonthBounds,
  zonedYearBounds,
} from '../utils/timezone.util';

@Injectable()
export class DashboardQueryService {
  constructor(private readonly prisma: PrismaService) {}

  async getTimezone(tenantId: string): Promise<string> {
    const row = await this.prisma.tenantProjection.findUnique({
      where: { tenantId },
    });
    return row?.timezone ?? 'UTC';
  }

  async getOverview(tenantId: string, timeZone: string) {
    const now = new Date();
    const today = zonedDayBounds(timeZone, now);
    const month = zonedMonthBounds(timeZone, now);
    const year = zonedYearBounds(timeZone, now);
    const last30 = resolveAnalyticsRange({
      timeZone,
      preset: 'last_30_days',
      now,
    });

    const counters = await this.prisma.tenantCounters.findUnique({
      where: { tenantId },
    });

    const [monthlyRevenue, yearlyRevenue, todaysCheckIns, attendanceLast30] =
      await Promise.all([
        this.sumPayments(tenantId, month.start, month.endExclusive),
        this.sumPayments(tenantId, year.start, year.endExclusive),
        this.prisma.attendanceFact.count({
          where: {
            tenantId,
            accessStatus: 'ALLOWED',
            checkInTime: { gte: today.start, lt: today.endExclusive },
          },
        }),
        this.prisma.attendanceFact.count({
          where: {
            tenantId,
            accessStatus: 'ALLOWED',
            checkInTime: { gte: last30.start, lt: last30.endExclusive },
          },
        }),
      ]);

    return {
      totalCustomers: counters?.totalCustomers ?? 0,
      activeCustomers: counters?.activeCustomers ?? 0,
      inactiveCustomers: counters?.inactiveCustomers ?? 0,
      totalMembershipPlans: counters?.totalMembershipPlans ?? 0,
      activeMembershipPlans: counters?.activeMembershipPlans ?? 0,
      activeSubscriptions: counters?.activeSubscriptions ?? 0,
      frozenSubscriptions: counters?.frozenSubscriptions ?? 0,
      expiredSubscriptions: counters?.expiredSubscriptions ?? 0,
      cancelledSubscriptions: counters?.cancelledSubscriptions ?? 0,
      pendingSubscriptions: counters?.pendingSubscriptions ?? 0,
      monthlyRevenue: monthlyRevenue.toString(),
      yearlyRevenue: yearlyRevenue.toString(),
      outstandingInvoices: counters?.outstandingInvoices ?? 0,
      outstandingInvoiceAmount: (
        counters?.outstandingInvoiceAmount ?? new Prisma.Decimal(0)
      ).toString(),
      todaysCheckIns,
      membersCurrentlyInside: Math.max(
        0,
        counters?.membersCurrentlyInside ?? 0,
      ),
      averageDailyAttendance: Math.round((attendanceLast30 / 30) * 100) / 100,
      timezone: timeZone,
    };
  }

  async getRevenue(
    tenantId: string,
    timeZone: string,
    query: DashboardRangeQueryDto,
  ) {
    const range = parseDashboardRange(timeZone, query);
    const payments = await this.prisma.paymentFact.findMany({
      where: {
        tenantId,
        paidAt: { gte: range.start, lt: range.endExclusive },
      },
      orderBy: { paidAt: 'asc' },
    });

    let revenue = new Prisma.Decimal(0);
    let refundAmount = new Prisma.Decimal(0);
    let refundCount = 0;
    let chargeCount = 0;
    let chargeSum = new Prisma.Decimal(0);
    const methodMap = new Map<
      string,
      { count: number; total: Prisma.Decimal }
    >();
    const dayMap = new Map<
      string,
      { revenue: Prisma.Decimal; count: number }
    >();

    for (const payment of payments) {
      const amount = new Prisma.Decimal(payment.amount.toString());
      revenue = revenue.add(amount);
      if (payment.isRefund || amount.lt(0)) {
        refundCount += 1;
        refundAmount = refundAmount.add(amount.abs());
      } else {
        chargeCount += 1;
        chargeSum = chargeSum.add(amount);
      }

      const existing = methodMap.get(payment.paymentMethod) ?? {
        count: 0,
        total: new Prisma.Decimal(0),
      };
      existing.count += 1;
      existing.total = existing.total.add(amount);
      methodMap.set(payment.paymentMethod, existing);

      const ymd = getZonedYmd(payment.paidAt, timeZone);
      const key = `${ymd.year}-${String(ymd.month).padStart(2, '0')}-${String(ymd.day).padStart(2, '0')}`;
      const bucket = dayMap.get(key) ?? {
        revenue: new Prisma.Decimal(0),
        count: 0,
      };
      bucket.revenue = bucket.revenue.add(amount);
      bucket.count += 1;
      dayMap.set(key, bucket);
    }

    const timeline: Array<{ date: string; revenue: string; count: number }> =
      [];
    let cursor = getZonedYmd(range.start, timeZone);
    const endYmd = getZonedYmd(
      new Date(range.endExclusive.getTime() - 1),
      timeZone,
    );
    for (let i = 0; i < 366; i += 1) {
      const key = `${cursor.year}-${String(cursor.month).padStart(2, '0')}-${String(cursor.day).padStart(2, '0')}`;
      const bucket = dayMap.get(key);
      timeline.push({
        date: key,
        revenue: bucket?.revenue.toString() ?? '0',
        count: bucket?.count ?? 0,
      });
      if (
        cursor.year === endYmd.year &&
        cursor.month === endYmd.month &&
        cursor.day === endYmd.day
      ) {
        break;
      }
      cursor = addCalendarDays(cursor, 1);
    }

    return {
      range: {
        start: range.start.toISOString(),
        endExclusive: range.endExclusive.toISOString(),
        preset: range.preset,
      },
      timezone: timeZone,
      totalRevenue: revenue.toString(),
      paymentCount: payments.length,
      refundCount,
      refundAmount: refundAmount.toString(),
      averagePayment:
        chargeCount > 0
          ? chargeSum.div(chargeCount).toDecimalPlaces(2).toString()
          : '0',
      paymentMethodBreakdown: [...methodMap.entries()].map(
        ([paymentMethod, stats]) => ({
          paymentMethod,
          count: stats.count,
          total: stats.total.toString(),
        }),
      ),
      timeline,
    };
  }

  async getMembers(
    tenantId: string,
    timeZone: string,
    query: DashboardRangeQueryDto,
  ) {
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
      cancelledInRange,
      planGroups,
    ] = await Promise.all([
      this.prisma.customerFact.count({
        where: {
          tenantId,
          createdAt: { gte: range.start, lt: range.endExclusive },
          deletedAt: null,
        },
      }),
      this.prisma.customerFact.count({
        where: { tenantId, status: 'ACTIVE', deletedAt: null },
      }),
      this.prisma.customerFact.count({
        where: { tenantId, status: 'INACTIVE', deletedAt: null },
      }),
      this.prisma.subscriptionFact.count({
        where: {
          tenantId,
          status: 'ACTIVE',
          endDate: { gte: today.start, lt: end7 },
        },
      }),
      this.prisma.subscriptionFact.count({
        where: {
          tenantId,
          status: 'ACTIVE',
          endDate: { gte: today.start, lt: end30 },
        },
      }),
      this.prisma.subscriptionLifecycleFact.count({
        where: {
          tenantId,
          eventType: 'CANCELLED',
          occurredAt: { gte: range.start, lt: range.endExclusive },
        },
      }),
      this.prisma.subscriptionFact.groupBy({
        by: ['membershipPlanId', 'planName'],
        where: { tenantId, status: 'ACTIVE' },
        _count: { _all: true },
      }),
    ]);

    return {
      range: {
        start: range.start.toISOString(),
        endExclusive: range.endExclusive.toISOString(),
        preset: range.preset,
      },
      timezone: timeZone,
      newCustomers,
      churnedCustomers: cancelledInRange,
      activeMembers,
      inactiveMembers,
      expiringIn7Days,
      expiringIn30Days,
      renewalsDueIn7Days: expiringIn7Days,
      renewalsDueIn30Days: expiringIn30Days,
      topMembershipPlans: planGroups
        .sort((a, b) => b._count._all - a._count._all)
        .slice(0, 5)
        .map((g) => ({
          membershipPlanId: g.membershipPlanId,
          name: g.planName || g.membershipPlanId,
          activeSubscriptions: g._count._all,
        })),
    };
  }

  async getAttendance(
    tenantId: string,
    timeZone: string,
    query: DashboardRangeQueryDto,
  ) {
    const range = parseDashboardRange(timeZone, query);
    const now = new Date();
    const today = zonedDayBounds(timeZone, now);
    const week = resolveAnalyticsRange({
      timeZone,
      preset: 'last_7_days',
      now,
    });
    const month = zonedMonthBounds(timeZone, now);

    const allowed = { tenantId, accessStatus: 'ALLOWED' as const };
    const denied = { tenantId, accessStatus: 'DENIED' as const };

    const [
      todaysAttendance,
      weeklyAttendance,
      monthlyAttendance,
      rangeAttendance,
      deniedEntries,
      deniedEntriesInRange,
      rangeRows,
    ] = await Promise.all([
      this.prisma.attendanceFact.count({
        where: {
          ...allowed,
          checkInTime: { gte: today.start, lt: today.endExclusive },
        },
      }),
      this.prisma.attendanceFact.count({
        where: {
          ...allowed,
          checkInTime: { gte: week.start, lt: week.endExclusive },
        },
      }),
      this.prisma.attendanceFact.count({
        where: {
          ...allowed,
          checkInTime: { gte: month.start, lt: month.endExclusive },
        },
      }),
      this.prisma.attendanceFact.count({
        where: {
          ...allowed,
          checkInTime: { gte: range.start, lt: range.endExclusive },
        },
      }),
      this.prisma.attendanceFact.count({
        where: {
          ...denied,
          checkInTime: { gte: today.start, lt: today.endExclusive },
        },
      }),
      this.prisma.attendanceFact.count({
        where: {
          ...denied,
          checkInTime: { gte: range.start, lt: range.endExclusive },
        },
      }),
      this.prisma.attendanceFact.findMany({
        where: {
          tenantId,
          accessStatus: { in: ['ALLOWED', 'DENIED'] },
          checkInTime: { gte: range.start, lt: range.endExclusive },
        },
        select: {
          accessStatus: true,
          checkInTime: true,
          durationMinutes: true,
          hourOfDay: true,
          weekday: true,
        },
      }),
    ]);

    const dayMap = new Map<string, { checkIns: number; denied: number }>();
    const weekdayCounts = new Map<string, number>();
    const hourCounts = new Map<number, number>();
    let durationSum = 0;
    let durationCount = 0;

    for (const row of rangeRows) {
      const ymd = getZonedYmd(row.checkInTime, timeZone);
      const key = `${ymd.year}-${String(ymd.month).padStart(2, '0')}-${String(ymd.day).padStart(2, '0')}`;
      const bucket = dayMap.get(key) ?? { checkIns: 0, denied: 0 };
      if (row.accessStatus === 'ALLOWED') {
        bucket.checkIns += 1;
        if (row.weekday) {
          weekdayCounts.set(
            row.weekday,
            (weekdayCounts.get(row.weekday) ?? 0) + 1,
          );
        }
        if (row.hourOfDay != null) {
          hourCounts.set(
            row.hourOfDay,
            (hourCounts.get(row.hourOfDay) ?? 0) + 1,
          );
        }
        if (row.durationMinutes != null) {
          durationSum += row.durationMinutes;
          durationCount += 1;
        }
      } else {
        bucket.denied += 1;
      }
      dayMap.set(key, bucket);
    }

    const dailyBreakdown: Array<{
      date: string;
      checkIns: number;
      denied: number;
    }> = [];
    let cursor = getZonedYmd(range.start, timeZone);
    const endYmd = getZonedYmd(
      new Date(range.endExclusive.getTime() - 1),
      timeZone,
    );
    for (let i = 0; i < 366; i += 1) {
      const key = `${cursor.year}-${String(cursor.month).padStart(2, '0')}-${String(cursor.day).padStart(2, '0')}`;
      const bucket = dayMap.get(key);
      dailyBreakdown.push({
        date: key,
        checkIns: bucket?.checkIns ?? 0,
        denied: bucket?.denied ?? 0,
      });
      if (
        cursor.year === endYmd.year &&
        cursor.month === endYmd.month &&
        cursor.day === endYmd.day
      ) {
        break;
      }
      cursor = addCalendarDays(cursor, 1);
    }

    const busiestDay =
      [...weekdayCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const busiestHour =
      [...hourCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    return {
      range: {
        start: range.start.toISOString(),
        endExclusive: range.endExclusive.toISOString(),
        preset: range.preset,
      },
      timezone: timeZone,
      todaysAttendance,
      weeklyAttendance,
      monthlyAttendance,
      rangeAttendance,
      deniedEntries,
      deniedEntriesInRange,
      busiestDay,
      busiestHour,
      averageVisitDurationMinutes:
        durationCount > 0
          ? Math.round((durationSum / durationCount) * 100) / 100
          : null,
      dailyBreakdown,
    };
  }

  async getSubscriptions(
    tenantId: string,
    timeZone: string,
    query: DashboardRangeQueryDto,
  ) {
    const range = parseDashboardRange(timeZone, query);
    const counters = await this.prisma.tenantCounters.findUnique({
      where: { tenantId },
    });

    const [planGroups, activations, renewals, cancellations] =
      await Promise.all([
        this.prisma.subscriptionFact.groupBy({
          by: ['membershipPlanId', 'planName'],
          where: { tenantId, status: 'ACTIVE' },
          _count: { _all: true },
        }),
        this.prisma.subscriptionLifecycleFact.count({
          where: {
            tenantId,
            eventType: 'ACTIVATED',
            occurredAt: { gte: range.start, lt: range.endExclusive },
          },
        }),
        this.prisma.subscriptionLifecycleFact.count({
          where: {
            tenantId,
            eventType: 'RENEWED',
            occurredAt: { gte: range.start, lt: range.endExclusive },
          },
        }),
        this.prisma.subscriptionLifecycleFact.count({
          where: {
            tenantId,
            eventType: 'CANCELLED',
            occurredAt: { gte: range.start, lt: range.endExclusive },
          },
        }),
      ]);

    const denom = activations + renewals;
    const renewalRate =
      denom > 0 ? Math.round((renewals / denom) * 10000) / 100 : 0;
    const cancellationRate =
      denom > 0 ? Math.round((cancellations / denom) * 10000) / 100 : 0;

    return {
      range: {
        start: range.start.toISOString(),
        endExclusive: range.endExclusive.toISOString(),
        preset: range.preset,
      },
      timezone: timeZone,
      active: counters?.activeSubscriptions ?? 0,
      pending: counters?.pendingSubscriptions ?? 0,
      frozen: counters?.frozenSubscriptions ?? 0,
      cancelled: counters?.cancelledSubscriptions ?? 0,
      expired: counters?.expiredSubscriptions ?? 0,
      planDistribution: planGroups.map((g) => ({
        membershipPlanId: g.membershipPlanId,
        name: g.planName || g.membershipPlanId,
        count: g._count._all,
      })),
      renewalRate,
      cancellationRate,
      renewalsInRange: renewals,
      cancellationsInRange: cancellations,
      activationsInRange: activations,
    };
  }

  private async sumPayments(
    tenantId: string,
    start: Date,
    endExclusive: Date,
  ): Promise<Prisma.Decimal> {
    const agg = await this.prisma.paymentFact.aggregate({
      where: {
        tenantId,
        paidAt: { gte: start, lt: endExclusive },
      },
      _sum: { amount: true },
    });
    return agg._sum.amount ?? new Prisma.Decimal(0);
  }
}
