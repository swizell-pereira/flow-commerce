import {
  BadRequestException,
  Body,
  Controller,
  NotFoundException,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { CustomerStatus } from '@prisma/client';
import { IsUUID } from 'class-validator';
import { Public } from '@flowcommerce/shared-auth';
import { ErrorCode } from '../../common/constants/error-codes';
import { InternalApiKeyGuard } from '../../common/guards/internal-api-key.guard';
import { notDeleted } from '../../common/utils/prisma-query.util';
import { PrismaService } from '../../database/prisma.service';

class TenantCustomerRequestDto {
  @IsUUID()
  tenantId!: string;

  @IsUUID()
  customerId!: string;
}

/**
 * Internal APIs for other services (subscription-service, payment-service,
 * attendance-service, api monolith) — authenticated via a shared static key,
 * never exposed to end users.
 */
@ApiExcludeController()
@Controller('internal/customers')
@Public()
@UseGuards(InternalApiKeyGuard)
export class CustomersInternalController {
  constructor(private readonly prisma: PrismaService) {}

  /** Identity snapshot for downstream services validating a customer reference. */
  @Post('snapshot')
  async snapshot(@Body() body: TenantCustomerRequestDto) {
    const customer = await this.prisma.customer.findFirst({
      where: {
        id: body.customerId,
        tenantId: body.tenantId,
        ...notDeleted(),
      },
    });

    if (!customer) {
      throw new NotFoundException({
        message: 'Customer not found',
        errorCode: ErrorCode.CUSTOMER_NOT_FOUND,
      });
    }

    return {
      data: {
        id: customer.id,
        status: customer.status,
        firstName: customer.firstName,
        lastName: customer.lastName,
        email: customer.email,
      },
    };
  }

  /** Rejects if the customer is missing, deleted, or not ACTIVE. */
  @Post('assert-active')
  async assertActive(@Body() body: TenantCustomerRequestDto) {
    const customer = await this.prisma.customer.findFirst({
      where: {
        id: body.customerId,
        tenantId: body.tenantId,
        ...notDeleted(),
      },
      select: { id: true, status: true },
    });

    if (!customer) {
      throw new NotFoundException({
        message: 'Customer not found',
        errorCode: ErrorCode.CUSTOMER_NOT_FOUND,
      });
    }

    if (customer.status !== CustomerStatus.ACTIVE) {
      throw new BadRequestException({
        message: 'Customer must be ACTIVE',
        errorCode: ErrorCode.CUSTOMER_INACTIVE,
      });
    }

    return { data: { id: customer.id, active: true } };
  }
}
