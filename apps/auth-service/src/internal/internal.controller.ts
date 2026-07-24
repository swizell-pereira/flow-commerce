import {
  Body,
  Controller,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { IsInt, IsUUID } from 'class-validator';
import { InternalApiKeyGuard, Public } from '@flowcommerce/shared-auth';
import { ErrorCode } from '@flowcommerce/shared-types';
import { TenantsService } from '../tenants/tenants.service';
import { UsersService } from '../users/users.service';

class TenantSnapshotDto {
  @IsUUID()
  tenantId!: string;
}

class UserValidateDto {
  @IsUUID()
  userId!: string;

  @IsInt()
  tokenVersion!: number;
}

@ApiExcludeController()
@Public()
@UseGuards(InternalApiKeyGuard)
@Controller('internal')
export class InternalController {
  constructor(
    private readonly tenants: TenantsService,
    private readonly users: UsersService,
  ) {}

  @Post('tenants/snapshot')
  async tenantSnapshot(@Body() dto: TenantSnapshotDto) {
    const tenant = await this.tenants.getById(dto.tenantId);
    return {
      data: {
        id: tenant.id,
        name: tenant.name,
        timezone: tenant.timezone,
        currency: tenant.currency,
        isActive: tenant.isActive,
      },
    };
  }

  @Post('users/validate')
  async validateUser(@Body() dto: UserValidateDto) {
    const user = await this.users.findById(dto.userId);
    if (!user || !user.isActive) {
      throw new UnauthorizedException({
        message: 'Unauthorized',
        errorCode: ErrorCode.AUTH_UNAUTHORIZED,
      });
    }
    if (user.tokenVersion !== dto.tokenVersion) {
      throw new UnauthorizedException({
        message: 'Token has been revoked',
        errorCode: ErrorCode.AUTH_INVALID_TOKEN,
      });
    }
    return {
      data: {
        id: user.id,
        tenantId: user.tenantId,
        role: user.role,
        tokenVersion: user.tokenVersion,
        isActive: user.isActive,
      },
    };
  }
}
