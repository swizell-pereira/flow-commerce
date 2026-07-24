import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SubscriptionStatus } from '@prisma/client';

export class SubscriptionResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tenantId!: string;

  @ApiProperty()
  customerId!: string;

  @ApiProperty()
  membershipPlanId!: string;

  @ApiPropertyOptional({ nullable: true })
  customerFirstName!: string | null;

  @ApiPropertyOptional({ nullable: true })
  customerLastName!: string | null;

  @ApiPropertyOptional({ nullable: true })
  customerEmail!: string | null;

  @ApiProperty({ enum: SubscriptionStatus })
  status!: SubscriptionStatus;

  @ApiProperty()
  startDate!: Date;

  @ApiProperty()
  endDate!: Date;

  @ApiPropertyOptional({ nullable: true })
  nextBillingDate!: Date | null;

  @ApiProperty({ description: 'Snapshotted plan price at purchase/change' })
  planPrice!: string;

  @ApiProperty()
  joiningFee!: string;

  @ApiProperty()
  taxPercentage!: string;

  @ApiProperty({ description: 'Total amount charged for current term' })
  amountPaid!: string;

  @ApiProperty()
  currency!: string;

  @ApiProperty()
  autoRenew!: boolean;

  @ApiPropertyOptional({ nullable: true })
  freezeStartDate!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  freezeEndDate!: Date | null;

  @ApiProperty()
  freezeDaysUsedYear!: number;

  @ApiPropertyOptional({ nullable: true })
  freezeUsageYear!: number | null;

  @ApiPropertyOptional({ nullable: true })
  cancelledAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  cancellationReason!: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
