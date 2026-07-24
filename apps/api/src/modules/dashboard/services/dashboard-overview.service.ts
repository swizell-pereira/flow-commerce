import { Injectable } from '@nestjs/common';
import {
  AccessStatus,
  CustomerStatus,
  InvoiceStatus,
  MembershipPlanStatus,
  PaymentStatus,
  Prisma,
  SubscriptionStatus,
} from '@prisma/client';
import { notDeleted } from '../../../common/utils/prisma-query.util';
import {
  resolveAnalyticsRange,
  zonedDayBounds,
  zonedMonthBounds,
  zonedYearBounds,
} from '../../../common/utils/timezone.util';
import { PrismaService } from '../../../database/prisma.service';

export interface OverviewMetrics {
  totalCustomers: number;
  activeCustomers: number;
  inactiveCustomers: number;
  totalMembershipPlans: number;
  activeMembershipPlans: number;
  activeSubscriptions: number;
  frozenSubscriptions: number;
  expiredSubscriptions: number;
  cancelledSubscriptions: number;
  pendingSubscriptions: number;
  monthlyRevenue: string;
  yearlyRevenue: string;
  outstandingInvoices: number;
  outstandingInvoiceAmount: string;
  todaysCheckIns: number;
  membersCurrentlyInside: number;
  averageDailyAttendance: number;
  timezone: string;
}

@Injectable()
export class DashboardOverviewService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(
    tenantId: string,
    timeZone: string,
  ): Promise<OverviewMetrics> {
    const now = new Date();
    const today = zonedDayBounds(timeZone, now);
    const month = zonedMonthBounds(timeZone, now);
    const year = zonedYearBounds(timeZone, now);
    const last30 = resolveAnalyticsRange({
      timeZone,
      preset: 'last_30_days',
      now,
    });

    const [
      totalCustomers,
      activeCustomers,
      inactiveCustomers,
      totalMembershipPlans,
      activeMembershipPlans,
      activeSubscriptions,
      frozenSubscriptions,
      expiredSubscriptions,
      cancelledSubscriptions,
      pendingSubscriptions,
      monthlyRevenueAgg,
      yearlyRevenueAgg,
      outstandingInvoices,
      outstandingAmountAgg,
      todaysCheckIns,
      membersCurrentlyInside,
      attendanceLast30,
    ] = await Promise.all([
      this.prisma.customer.count({
        where: { tenantId, ...notDeleted() },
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
      this.prisma.membershipPlan.count({
        where: { tenantId, ...notDeleted() },
      }),
      this.prisma.membershipPlan.count({
        where: {
          tenantId,
          status: MembershipPlanStatus.ACTIVE,
          ...notDeleted(),
        },
      }),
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
          status: SubscriptionStatus.FROZEN,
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
          status: SubscriptionStatus.PENDING,
          ...notDeleted(),
        },
      }),
      this.prisma.payment.aggregate({
        where: {
          tenantId,
          status: PaymentStatus.PAID,
          paidAt: { gte: month.start, lt: month.endExclusive },
        },
        _sum: { totalAmount: true },
      }),
      this.prisma.payment.aggregate({
        where: {
          tenantId,
          status: PaymentStatus.PAID,
          paidAt: { gte: year.start, lt: year.endExclusive },
        },
        _sum: { totalAmount: true },
      }),
      this.prisma.invoice.count({
        where: { tenantId, status: InvoiceStatus.DRAFT },
      }),
      this.prisma.invoice.aggregate({
        where: { tenantId, status: InvoiceStatus.DRAFT },
        _sum: { totalAmount: true },
      }),
      this.prisma.attendance.count({
        where: {
          tenantId,
          accessStatus: AccessStatus.ALLOWED,
          checkInTime: { gte: today.start, lt: today.endExclusive },
        },
      }),
      this.prisma.attendance.count({
        where: {
          tenantId,
          accessStatus: AccessStatus.ALLOWED,
          checkOutTime: null,
        },
      }),
      this.prisma.attendance.count({
        where: {
          tenantId,
          accessStatus: AccessStatus.ALLOWED,
          checkInTime: { gte: last30.start, lt: last30.endExclusive },
        },
      }),
    ]);

    return {
      totalCustomers,
      activeCustomers,
      inactiveCustomers,
      totalMembershipPlans,
      activeMembershipPlans,
      activeSubscriptions,
      frozenSubscriptions,
      expiredSubscriptions,
      cancelledSubscriptions,
      pendingSubscriptions,
      monthlyRevenue: decimalOrZero(monthlyRevenueAgg._sum.totalAmount),
      yearlyRevenue: decimalOrZero(yearlyRevenueAgg._sum.totalAmount),
      outstandingInvoices,
      outstandingInvoiceAmount: decimalOrZero(
        outstandingAmountAgg._sum.totalAmount,
      ),
      todaysCheckIns,
      membersCurrentlyInside,
      averageDailyAttendance: Math.round((attendanceLast30 / 30) * 100) / 100,
      timezone: timeZone,
    };
  }
}

function decimalOrZero(value: Prisma.Decimal | null | undefined): string {
  return value?.toString() ?? '0';
}
