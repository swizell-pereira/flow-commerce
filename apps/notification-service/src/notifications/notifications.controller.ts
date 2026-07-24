import {
  Controller,
  Get,
  Headers,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { NotificationService } from './notification.service';

class ListNotificationsQuery {
  @IsUUID()
  tenantId!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  take?: number;
}

@ApiTags('Notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationService,
    private readonly config: ConfigService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'List recent notifications for a tenant (INTERNAL_API_KEY until auth-service)',
  })
  @ApiHeader({ name: 'x-internal-api-key', required: true })
  async list(
    @Headers('x-internal-api-key') apiKey: string | undefined,
    @Query() query: ListNotificationsQuery,
  ) {
    this.assertInternalKey(apiKey);
    const rows = await this.notifications.listByTenant(
      query.tenantId,
      query.take ?? 50,
    );
    return { data: rows };
  }

  private assertInternalKey(apiKey: string | undefined): void {
    const expected = this.config.get<string>('INTERNAL_API_KEY');
    if (!apiKey || apiKey !== expected) {
      throw new UnauthorizedException('Invalid internal API key');
    }
  }
}
