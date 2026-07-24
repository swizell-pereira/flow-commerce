import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class ChangePlanDto {
  @ApiProperty({
    format: 'uuid',
    description: 'Target membership plan id',
  })
  @IsUUID()
  membershipPlanId!: string;
}
