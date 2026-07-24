import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional } from 'class-validator';

export enum DashboardRangePreset {
  TODAY = 'today',
  LAST_7_DAYS = 'last_7_days',
  LAST_30_DAYS = 'last_30_days',
  THIS_MONTH = 'this_month',
  THIS_YEAR = 'this_year',
}

export class DashboardRangeQueryDto {
  @ApiPropertyOptional({
    enum: DashboardRangePreset,
    default: DashboardRangePreset.THIS_MONTH,
  })
  @IsOptional()
  @IsEnum(DashboardRangePreset)
  preset?: DashboardRangePreset;

  @ApiPropertyOptional({
    description: 'Inclusive start date YYYY-MM-DD (tenant timezone)',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    description: 'Inclusive end date YYYY-MM-DD (tenant timezone)',
  })
  @IsOptional()
  @IsDateString()
  to?: string;
}
