import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DurationUnit, MembershipPlanStatus } from '@prisma/client';

export class MembershipPlanResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  tenantId!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ nullable: true, type: String })
  description!: string | null;

  @ApiProperty()
  duration!: number;

  @ApiProperty({ enum: DurationUnit })
  durationUnit!: DurationUnit;

  @ApiProperty({ example: '999.00' })
  price!: string;

  @ApiProperty({ example: '0.00' })
  joiningFee!: string;

  @ApiProperty({ example: 'INR' })
  currency!: string;

  @ApiProperty({ enum: MembershipPlanStatus })
  status!: MembershipPlanStatus;

  @ApiPropertyOptional({ nullable: true, type: Number })
  maxVisitsPerDay!: number | null;

  @ApiPropertyOptional({ nullable: true, type: Number })
  maxActiveMembers!: number | null;

  @ApiProperty()
  freezeAllowed!: boolean;

  @ApiProperty()
  freezeDaysPerYear!: number;

  @ApiProperty()
  cancellationNoticeDays!: number;

  @ApiProperty({ example: '18.00' })
  taxPercentage!: string;

  @ApiProperty()
  displayOrder!: number;

  @ApiProperty({ format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: Date;
}
