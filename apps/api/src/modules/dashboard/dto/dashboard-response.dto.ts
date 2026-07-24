import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentMethod } from '@prisma/client';

export class DashboardOverviewResponseDto {
  @ApiProperty() totalCustomers!: number;
  @ApiProperty() activeCustomers!: number;
  @ApiProperty() inactiveCustomers!: number;
  @ApiProperty() totalMembershipPlans!: number;
  @ApiProperty() activeMembershipPlans!: number;
  @ApiProperty() activeSubscriptions!: number;
  @ApiProperty() frozenSubscriptions!: number;
  @ApiProperty() expiredSubscriptions!: number;
  @ApiProperty() cancelledSubscriptions!: number;
  @ApiProperty() pendingSubscriptions!: number;
  @ApiProperty({ description: 'Net PAID payment totals this calendar month' })
  monthlyRevenue!: string;
  @ApiProperty({ description: 'Net PAID payment totals this calendar year' })
  yearlyRevenue!: string;
  @ApiProperty() outstandingInvoices!: number;
  @ApiProperty() outstandingInvoiceAmount!: string;
  @ApiProperty() todaysCheckIns!: number;
  @ApiProperty() membersCurrentlyInside!: number;
  @ApiProperty({
    description: 'ALLOWED check-ins last 30 days / 30 (tenant TZ)',
  })
  averageDailyAttendance!: number;
  @ApiProperty() timezone!: string;
}

export class RevenueTimelinePointDto {
  @ApiProperty() date!: string;
  @ApiProperty() revenue!: string;
  @ApiProperty() count!: number;
}

export class PaymentMethodBreakdownDto {
  @ApiProperty({ enum: PaymentMethod }) paymentMethod!: PaymentMethod;
  @ApiProperty() count!: number;
  @ApiProperty() total!: string;
}

export class DashboardRangeMetaDto {
  @ApiProperty() start!: string;
  @ApiProperty() endExclusive!: string;
  @ApiProperty() preset!: string;
}

export class DashboardRevenueResponseDto {
  @ApiProperty({ type: DashboardRangeMetaDto }) range!: DashboardRangeMetaDto;
  @ApiProperty() timezone!: string;
  @ApiProperty() totalRevenue!: string;
  @ApiProperty() paymentCount!: number;
  @ApiProperty() refundCount!: number;
  @ApiProperty() refundAmount!: string;
  @ApiProperty() averagePayment!: string;
  @ApiProperty({ type: [PaymentMethodBreakdownDto] })
  paymentMethodBreakdown!: PaymentMethodBreakdownDto[];
  @ApiProperty({ type: [RevenueTimelinePointDto] })
  timeline!: RevenueTimelinePointDto[];
}

export class TopPlanDto {
  @ApiProperty() membershipPlanId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() activeSubscriptions!: number;
}

export class DashboardMembersResponseDto {
  @ApiProperty({ type: DashboardRangeMetaDto }) range!: DashboardRangeMetaDto;
  @ApiProperty() timezone!: string;
  @ApiProperty() newCustomers!: number;
  @ApiProperty() churnedCustomers!: number;
  @ApiProperty() activeMembers!: number;
  @ApiProperty() inactiveMembers!: number;
  @ApiProperty() expiringIn7Days!: number;
  @ApiProperty() expiringIn30Days!: number;
  @ApiProperty() renewalsDueIn7Days!: number;
  @ApiProperty() renewalsDueIn30Days!: number;
  @ApiProperty({ type: [TopPlanDto] }) topMembershipPlans!: TopPlanDto[];
}

export class AttendanceDailyPointDto {
  @ApiProperty() date!: string;
  @ApiProperty() checkIns!: number;
  @ApiProperty() denied!: number;
}

export class DashboardAttendanceResponseDto {
  @ApiProperty({ type: DashboardRangeMetaDto }) range!: DashboardRangeMetaDto;
  @ApiProperty() timezone!: string;
  @ApiProperty() todaysAttendance!: number;
  @ApiProperty() weeklyAttendance!: number;
  @ApiProperty() monthlyAttendance!: number;
  @ApiProperty() rangeAttendance!: number;
  @ApiProperty({ description: 'Denied entries today' })
  deniedEntries!: number;
  @ApiProperty() deniedEntriesInRange!: number;
  @ApiPropertyOptional({ nullable: true }) busiestDay!: string | null;
  @ApiPropertyOptional({ nullable: true }) busiestHour!: number | null;
  @ApiPropertyOptional({ nullable: true })
  averageVisitDurationMinutes!: number | null;
  @ApiProperty({ type: [AttendanceDailyPointDto] })
  dailyBreakdown!: AttendanceDailyPointDto[];
}

export class PlanDistributionDto {
  @ApiProperty() membershipPlanId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() count!: number;
}

export class DashboardSubscriptionsResponseDto {
  @ApiProperty({ type: DashboardRangeMetaDto }) range!: DashboardRangeMetaDto;
  @ApiProperty() timezone!: string;
  @ApiProperty() active!: number;
  @ApiProperty() pending!: number;
  @ApiProperty() frozen!: number;
  @ApiProperty() cancelled!: number;
  @ApiProperty() expired!: number;
  @ApiProperty({ type: [PlanDistributionDto] })
  planDistribution!: PlanDistributionDto[];
  @ApiProperty({
    description:
      'Renewals / (activations + renewals) in range, percent 0-100',
  })
  renewalRate!: number;
  @ApiProperty({
    description:
      'Cancellations / (activations + renewals) in range, percent 0-100',
  })
  cancellationRate!: number;
  @ApiProperty() renewalsInRange!: number;
  @ApiProperty() cancellationsInRange!: number;
  @ApiProperty() activationsInRange!: number;
}
