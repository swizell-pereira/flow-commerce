import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import { DomainEventBus } from '../../common/events/domain-event.bus';
import { DOMAIN_EVENTS } from '../../common/events/domain-events';
import { notDeleted } from '../../common/utils/prisma-query.util';
import { PrismaService } from '../../database/prisma.service';
import { AuthRemoteClient } from '../auth/auth-remote.client';
import { TenantResponseDto } from './dto/tenant-response.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { toTenantResponseDto } from './mappers/tenant.mapper';

@Injectable()
export class TenantsService {
  private readonly logger = new Logger(TenantsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: DomainEventBus,
    private readonly remote: AuthRemoteClient,
  ) {}

  async create(name: string, email: string, createdBy?: string) {
    return this.prisma.tenant.create({
      data: {
        name,
        email: email.toLowerCase().trim(),
        createdBy,
        updatedBy: createdBy,
      },
    });
  }

  async getById(
    tenantId: string,
    authHeader?: string,
  ): Promise<TenantResponseDto> {
    if (this.remote.isEnabled()) {
      return this.remote.tenantsGetMe(authHeader) as Promise<TenantResponseDto>;
    }
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, ...notDeleted() },
    });

    if (!tenant) {
      throw new NotFoundException({
        message: 'Tenant not found',
        errorCode: ErrorCode.TENANT_NOT_FOUND,
      });
    }

    return toTenantResponseDto(tenant);
  }

  async updateMe(
    tenantId: string,
    actorUserId: string,
    dto: UpdateTenantDto,
    authHeader?: string,
  ): Promise<TenantResponseDto> {
    if (this.remote.isEnabled()) {
      return this.remote.tenantsUpdateMe(
        dto,
        authHeader,
      ) as Promise<TenantResponseDto>;
    }
    const existing = await this.prisma.tenant.findFirst({
      where: { id: tenantId, ...notDeleted() },
    });

    if (!existing) {
      throw new NotFoundException({
        message: 'Tenant not found',
        errorCode: ErrorCode.TENANT_NOT_FOUND,
      });
    }

    const data: Prisma.TenantUpdateInput = {
      updatedBy: actorUserId,
    };

    if (dto.businessName !== undefined) {
      data.name = dto.businessName.trim();
    }
    if (dto.email !== undefined) {
      data.email = dto.email.toLowerCase().trim();
    }
    if (dto.phone !== undefined) {
      data.phone = dto.phone.trim();
    }
    if (dto.address !== undefined) {
      data.address = dto.address.trim();
    }
    if (dto.timezone !== undefined) {
      data.timezone = dto.timezone;
    }
    if (dto.currency !== undefined) {
      data.currency = dto.currency.toUpperCase();
    }
    if (dto.logo !== undefined) {
      data.logo = dto.logo;
    }

    try {
      const updated = await this.prisma.tenant.update({
        where: { id: tenantId },
        data,
      });

      this.logger.log(
        `Tenant updated tenantId=${tenantId} actorUserId=${actorUserId}`,
      );

      await this.events.publish(DOMAIN_EVENTS.TENANT_UPDATED, tenantId, {
        timezone: updated.timezone,
        currency: updated.currency,
        name: updated.name,
      });

      return toTenantResponseDto(updated);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException({
          message: 'Tenant email already exists',
          errorCode: ErrorCode.CONFLICT,
        });
      }
      throw error;
    }
  }
}
