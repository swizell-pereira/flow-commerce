import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccessDenialReason, AccessStatus } from '@prisma/client';

export class AttendanceResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tenantId!: string;

  @ApiProperty()
  customerId!: string;

  @ApiPropertyOptional({ nullable: true })
  subscriptionId!: string | null;

  @ApiProperty()
  checkInTime!: Date;

  @ApiPropertyOptional({ nullable: true })
  checkOutTime!: Date | null;

  @ApiProperty({ enum: AccessStatus })
  accessStatus!: AccessStatus;

  @ApiPropertyOptional({ enum: AccessDenialReason, nullable: true })
  denialReason!: AccessDenialReason | null;

  @ApiPropertyOptional({ nullable: true })
  attendedBy!: string | null;

  @ApiPropertyOptional({ nullable: true })
  notes!: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
