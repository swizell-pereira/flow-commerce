import { Injectable } from '@nestjs/common';
import { PaymentMethod, PaymentPurpose, PaymentStatus, Prisma } from '@prisma/client';
import { addCalendarDays, getZonedYmd } from '../../../common/utils/timezone.util';
import { PrismaService } from '../../../database/prisma.service';
import { DashboardRangeQueryDto } from '../dto/dashboard-range-query.dto';
import { parseDashboardRange } from '../utils/parse-dashboard-range.util';

export interface RevenueAnalytics {
  range: { start: string; endExclusive: string; preset: string };
  timezone: string;
  totalRevenue: string;
  paymentCount: number;
  refundCount: number;
  refundAmount: string;
  averagePayment: string;
  paymentMethodBreakdown: Array<{
    paymentMethod: PaymentMethod;
    count: number;
    total: string;
  }>;
  timeline: Array<{ date: string; revenue: string; count: number }>;
}

@Injectable()
export class RevenueAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getRevenue(
    tenantId: string,
    timeZone: string,
    query: DashboardRangeQueryDto,
  ): Promise<RevenueAnalytics> {
    const range = parseDashboardRange(timeZone, query);

    const payments = await this.prisma.payment.findMany({
      where: {
        tenantId,
        status: PaymentStatus.PAID,
        paidAt: { gte: range.start, lt: range.endExclusive },
      },
      select: {
        totalAmount: true,
        paymentMethod: true,
        purpose: true,
        paidAt: true,
      },
      orderBy: { paidAt: 'asc' },
    });

    let revenue = new Prisma.Decimal(0);
    let refundAmount = new Prisma.Decimal(0);
    let refundCount = 0;
    let chargeCount = 0;
    let chargeSum = new Prisma.Decimal(0);
    const methodMap = new Map<
      PaymentMethod,
      { count: number; total: Prisma.Decimal }
    >();
    const dayMap = new Map<string, { revenue: Prisma.Decimal; count: number }>();

    for (const payment of payments) {
      const amount = new Prisma.Decimal(payment.totalAmount.toString());
      revenue = revenue.add(amount);

      if (payment.purpose === PaymentPurpose.REFUND || amount.lt(0)) {
        refundCount += 1;
        refundAmount = refundAmount.add(amount.abs());
      } else {
        chargeCount += 1;
        chargeSum = chargeSum.add(amount);
      }

      const method = payment.paymentMethod;
      const existing = methodMap.get(method) ?? {
        count: 0,
        total: new Prisma.Decimal(0),
      };
      existing.count += 1;
      existing.total = existing.total.add(amount);
      methodMap.set(method, existing);

      if (payment.paidAt) {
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
    }

    const timeline: RevenueAnalytics['timeline'] = [];
    let cursor = getZonedYmd(range.start, timeZone);
    const endYmd = getZonedYmd(
      new Date(range.endExclusive.getTime() - 1),
      timeZone,
    );
    // Cap timeline length to 366 days to avoid huge responses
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

    const averagePayment =
      chargeCount > 0
        ? chargeSum.div(chargeCount).toDecimalPlaces(2).toString()
        : '0';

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
      averagePayment,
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
}
