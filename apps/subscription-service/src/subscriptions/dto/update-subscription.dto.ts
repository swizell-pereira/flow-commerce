import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsOptional } from 'class-validator';

/**
 * PATCH only allows safe operational fields.
 * Status / plan changes go through dedicated workflow endpoints.
 */
export class UpdateSubscriptionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  autoRenew?: boolean;

  @ApiPropertyOptional({
    description: 'ISO date for next billing. Null clears the date.',
    nullable: true,
  })
  @IsOptional()
  @IsDateString()
  nextBillingDate?: string | null;
}
