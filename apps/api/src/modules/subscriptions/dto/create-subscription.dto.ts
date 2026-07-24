import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsUUID,
} from 'class-validator';

export class CreateSubscriptionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  customerId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  membershipPlanId!: string;

  @ApiPropertyOptional({
    description: 'ISO date (YYYY-MM-DD). Defaults to today (UTC).',
    example: '2026-07-23',
  })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  autoRenew?: boolean;

  @ApiPropertyOptional({
    default: false,
    description:
      'When true, creates subscription as PENDING until first successful payment',
  })
  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  startPending?: boolean;
}
