import { ApiPropertyOptional } from '@nestjs/swagger';
import { AccessStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsUUID,
} from 'class-validator';
import { PageOptionsDto } from '../../../common/dto/page-options.dto';

export class AttendanceQueryDto extends PageOptionsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @ApiPropertyOptional({ enum: AccessStatus })
  @IsOptional()
  @IsEnum(AccessStatus)
  accessStatus?: AccessStatus;

  @ApiPropertyOptional({ description: 'Filter checkIns on/after this date' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'Filter checkIns on/before this date' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({
    description: 'Only visits with check-in during today (UTC)',
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  today?: boolean;

  @ApiPropertyOptional({
    description: 'Currently inside (ALLOWED and no checkOutTime)',
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  currentlyInside?: boolean;

  @ApiPropertyOptional({ description: 'Only DENIED access attempts' })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  deniedOnly?: boolean;
}
