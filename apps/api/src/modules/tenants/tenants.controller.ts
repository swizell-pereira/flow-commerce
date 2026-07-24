import { Body, Controller, Get, Headers, Patch } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { TenantResponseDto } from './dto/tenant-response.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { TenantsService } from './tenants.service';

@ApiTags('Tenants')
@ApiBearerAuth()
@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Get('me')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'Get current tenant profile' })
  @ApiResponse({ status: 200, type: TenantResponseDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  getMe(
    @CurrentUser() user: AuthenticatedUser,
    @Headers('authorization') authorization?: string,
  ): Promise<TenantResponseDto> {
    return this.tenantsService.getById(user.tenantId, authorization);
  }

  @Patch('me')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Update current tenant profile' })
  @ApiResponse({ status: 200, type: TenantResponseDto })
  @ApiResponse({ status: 403, description: 'Forbidden for STAFF' })
  updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateTenantDto,
    @Headers('authorization') authorization?: string,
  ): Promise<TenantResponseDto> {
    return this.tenantsService.updateMe(
      user.tenantId,
      user.id,
      dto,
      authorization,
    );
  }
}
