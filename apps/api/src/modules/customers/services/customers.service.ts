import { Injectable, Logger } from '@nestjs/common';
import { Customer, CustomerStatus } from '@prisma/client';
import { ErrorCode } from '../../../common/constants/error-codes';
import { DomainEventBus } from '../../../common/events/domain-event.bus';
import { DOMAIN_EVENTS } from '../../../common/events/domain-events';
import type { ResponsePayload } from '../../../common/interfaces/api-response.interface';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { throwIfUniqueConstraint } from '../../../common/utils/prisma-errors.util';
import { uniqueSafeDeletedValue } from '../../../common/utils/soft-delete.util';
import { updateTenantScoped } from '../../../common/utils/tenant-write.util';
import { PrismaService } from '../../../database/prisma.service';
import { CreateCustomerDto } from '../dto/create-customer.dto';
import { CustomerQueryDto } from '../dto/customer-query.dto';
import { CustomerResponseDto } from '../dto/customer-response.dto';
import { UpdateCustomerDto } from '../dto/update-customer.dto';
import { toCustomerResponseDto } from '../mappers/customer.mapper';
import { CustomerAccessPolicy } from '../policies/customer-access.policy';
import { CustomerSearchService } from './customer-search.service';
import { CustomerValidationService } from './customer-validation.service';
import { CustomersRemoteClient } from './customers-remote.client';

/**
 * Dual-mode facade:
 * - CUSTOMER_SERVICE_URL set → HTTP strangler to customer-service
 * - unset → local Prisma customers (dev / e2e)
 */
@Injectable()
export class CustomersService {
  private readonly logger = new Logger(CustomersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly validation: CustomerValidationService,
    private readonly searchService: CustomerSearchService,
    private readonly accessPolicy: CustomerAccessPolicy,
    private readonly events: DomainEventBus,
    private readonly remote: CustomersRemoteClient,
  ) {}

  findMany(
    actor: AuthenticatedUser,
    query: CustomerQueryDto,
    authHeader?: string,
  ): Promise<ResponsePayload<CustomerResponseDto[]>> {
    this.accessPolicy.assertCanRead(actor);
    if (this.remote.isEnabled()) {
      return this.remote.findMany(actor, query, authHeader) as Promise<
        ResponsePayload<CustomerResponseDto[]>
      >;
    }
    return this.searchService.search(actor.tenantId, query);
  }

  async findOne(
    actor: AuthenticatedUser,
    customerId: string,
    authHeader?: string,
  ): Promise<CustomerResponseDto> {
    this.accessPolicy.assertCanRead(actor);
    if (this.remote.isEnabled()) {
      return this.remote.findOne(actor, customerId, authHeader) as Promise<CustomerResponseDto>;
    }
    const customer = await this.validation.getActiveOrThrow(
      actor.tenantId,
      customerId,
    );
    return toCustomerResponseDto(customer);
  }

  async create(
    actor: AuthenticatedUser,
    dto: CreateCustomerDto,
    authHeader?: string,
  ): Promise<CustomerResponseDto> {
    this.accessPolicy.assertCanWrite(actor);
    if (this.remote.isEnabled()) {
      return this.remote.create(actor, dto, authHeader) as Promise<CustomerResponseDto>;
    }

    const email = dto.email.toLowerCase().trim();
    await this.validation.assertEmailAvailable(actor.tenantId, email);

    try {
      const customer = await this.prisma.customer.create({
        data: {
          tenantId: actor.tenantId,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          email,
          phone: dto.phone?.trim() || null,
          dateOfBirth: dto.dateOfBirth ?? null,
          gender: dto.gender ?? null,
          address: dto.address?.trim() || null,
          emergencyContactName: dto.emergencyContactName?.trim() || null,
          emergencyContactPhone: dto.emergencyContactPhone?.trim() || null,
          medicalNotes: dto.medicalNotes?.trim() || null,
          notes: dto.notes?.trim() || null,
          profilePhotoUrl: dto.profilePhotoUrl ?? null,
          status: dto.status ?? CustomerStatus.ACTIVE,
          createdBy: actor.id,
          updatedBy: actor.id,
        },
      });

      this.logger.log(
        `Customer created customerId=${customer.id} tenantId=${actor.tenantId} actorUserId=${actor.id}`,
      );

      await this.events.publish(DOMAIN_EVENTS.CUSTOMER_CREATED, actor.tenantId, {
        customerId: customer.id,
        status: customer.status,
        createdAt: customer.createdAt.toISOString(),
      });

      return toCustomerResponseDto(customer);
    } catch (error) {
      throwIfUniqueConstraint(
        error,
        'Customer email already exists for this tenant',
        ErrorCode.CUSTOMER_ALREADY_EXISTS,
      );
    }
  }

  async update(
    actor: AuthenticatedUser,
    customerId: string,
    dto: UpdateCustomerDto,
    authHeader?: string,
  ): Promise<CustomerResponseDto> {
    this.accessPolicy.assertCanWrite(actor);
    if (this.remote.isEnabled()) {
      return this.remote.update(
        actor,
        customerId,
        dto,
        authHeader,
      ) as Promise<CustomerResponseDto>;
    }

    const existing = await this.validation.getActiveOrThrow(
      actor.tenantId,
      customerId,
    );

    if (dto.email !== undefined) {
      await this.validation.assertEmailAvailable(
        actor.tenantId,
        dto.email,
        customerId,
      );
    }

    const data: Record<string, unknown> = {
      updatedBy: actor.id,
    };

    if (dto.firstName !== undefined) data.firstName = dto.firstName.trim();
    if (dto.lastName !== undefined) data.lastName = dto.lastName.trim();
    if (dto.email !== undefined) data.email = dto.email.toLowerCase().trim();
    if (dto.phone !== undefined) data.phone = dto.phone.trim() || null;
    if (dto.dateOfBirth !== undefined) data.dateOfBirth = dto.dateOfBirth;
    if (dto.gender !== undefined) data.gender = dto.gender;
    if (dto.address !== undefined) data.address = dto.address.trim() || null;
    if (dto.emergencyContactName !== undefined) {
      data.emergencyContactName = dto.emergencyContactName.trim() || null;
    }
    if (dto.emergencyContactPhone !== undefined) {
      data.emergencyContactPhone = dto.emergencyContactPhone.trim() || null;
    }
    if (dto.medicalNotes !== undefined) {
      data.medicalNotes = dto.medicalNotes.trim() || null;
    }
    if (dto.notes !== undefined) data.notes = dto.notes.trim() || null;
    if (dto.profilePhotoUrl !== undefined) {
      data.profilePhotoUrl = dto.profilePhotoUrl;
    }
    if (dto.status !== undefined) data.status = dto.status;

    try {
      const updated = await updateTenantScoped<Customer>(this.prisma.customer, {
        id: customerId,
        tenantId: actor.tenantId,
        data,
        notFoundMessage: 'Customer not found',
        notFoundCode: ErrorCode.CUSTOMER_NOT_FOUND,
      });

      this.logger.log(
        `Customer updated customerId=${customerId} tenantId=${actor.tenantId} actorUserId=${actor.id}`,
      );

      if (dto.status !== undefined && dto.status !== existing.status) {
        await this.events.publish(
          DOMAIN_EVENTS.CUSTOMER_STATUS_CHANGED,
          actor.tenantId,
          {
            customerId,
            previousStatus: existing.status,
            status: updated.status,
          },
        );
      }

      return toCustomerResponseDto(updated);
    } catch (error) {
      throwIfUniqueConstraint(
        error,
        'Customer email already exists for this tenant',
        ErrorCode.CUSTOMER_ALREADY_EXISTS,
      );
    }
  }

  async softDelete(
    actor: AuthenticatedUser,
    customerId: string,
    authHeader?: string,
  ): Promise<CustomerResponseDto> {
    this.accessPolicy.assertCanDelete(actor);
    if (this.remote.isEnabled()) {
      return this.remote.softDelete(
        actor,
        customerId,
        authHeader,
      ) as Promise<CustomerResponseDto>;
    }

    const existing = await this.validation.getActiveOrThrow(
      actor.tenantId,
      customerId,
    );
    await this.validation.assertCanSoftDelete(actor.tenantId, customerId);

    const deleted = await updateTenantScoped<Customer>(this.prisma.customer, {
      id: customerId,
      tenantId: actor.tenantId,
      data: {
        deletedAt: new Date(),
        status: CustomerStatus.INACTIVE,
        email: uniqueSafeDeletedValue(existing.email, customerId),
        updatedBy: actor.id,
      },
      notFoundMessage: 'Customer not found',
      notFoundCode: ErrorCode.CUSTOMER_NOT_FOUND,
    });

    this.logger.log(
      `Customer soft-deleted customerId=${customerId} tenantId=${actor.tenantId} actorUserId=${actor.id}`,
    );

    return toCustomerResponseDto(deleted);
  }
}
