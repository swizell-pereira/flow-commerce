import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DurationUnit, MembershipPlanStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { CURRENCY_CODE_REGEX } from '../../../common/validators/is-timezone.validator';

export class CreateMembershipPlanDto {
  @ApiProperty({ example: 'Gold Monthly' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ example: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  duration!: number;

  @ApiProperty({ enum: DurationUnit, example: DurationUnit.MONTH })
  @IsEnum(DurationUnit)
  durationUnit!: DurationUnit;

  @ApiProperty({ example: 999.0, minimum: 0 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price!: number;

  @ApiPropertyOptional({ example: 0, minimum: 0, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  joiningFee?: number;

  @ApiPropertyOptional({ example: 'INR' })
  @IsOptional()
  @IsString()
  @Matches(CURRENCY_CODE_REGEX, {
    message: 'currency must be a 3-letter ISO code',
  })
  currency?: string;

  @ApiPropertyOptional({
    enum: MembershipPlanStatus,
    default: MembershipPlanStatus.ACTIVE,
  })
  @IsOptional()
  @IsEnum(MembershipPlanStatus)
  status?: MembershipPlanStatus;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxVisitsPerDay?: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxActiveMembers?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  freezeAllowed?: boolean;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  freezeDaysPerYear?: number;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  cancellationNoticeDays?: number;

  @ApiPropertyOptional({ example: 18, minimum: 0, maximum: 100, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  taxPercentage?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  displayOrder?: number;
}
