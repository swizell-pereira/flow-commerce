import { Body, Controller, NotFoundException, Post, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { ErrorCode } from '../../../common/constants/error-codes';
import { LIVE_SUBSCRIPTION_STATUSES } from '../../../common/constants/live-subscription.constants';
import { Public } from '../../../common/decorators/public.decorator';
import { InternalApiKeyGuard } from '../../../common/guards/internal-api-key.guard';
import { notDeleted } from '../../../common/utils/prisma-query.util';
import { PrismaService } from '../../../database/prisma.service';
import { CustomersRemoteClient } from '../../customers/services/customers-remote.client';
import { SubscriptionsRemoteClient } from '../services/subscriptions-remote.client';

class CustomerSnapshotRequestDto {
  @IsUUID()
  tenantId!: string;

  @IsUUID()
  customerId!: string;
}

class HasLiveRequestDto {
  @IsUUID()
  tenantId!: string;

  @IsUUID()
  customerId!: string;
}

/**
 * Internal APIs for subscription-service / customer-service.
 * CustomersRemoteClient is registered here to avoid Customers↔Subscriptions import cycles.
 */
@ApiExcludeController()
@Controller('internal/subscriptions')
@Public()
@UseGuards(InternalApiKeyGuard)
export class SubscriptionsInternalController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly customersRemote: CustomersRemoteClient,
    private readonly subscriptionsRemote: SubscriptionsRemoteClient,
  ) {}

  @Post('customer-snapshot')
  async customerSnapshot(@Body() body: CustomerSnapshotRequestDto) {
    if (this.customersRemote.isEnabled()) {
      const snapshot = await this.customersRemote.snapshot(
        body.tenantId,
        body.customerId,
      );
      return { data: snapshot };
    }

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

  /** Fallback for customer-service delete guard when SUBSCRIPTION_SERVICE_URL unset on that service. */
  @Post('has-live')
  async hasLive(@Body() body: HasLiveRequestDto) {
    if (this.subscriptionsRemote.isEnabled()) {
      const hasLive = await this.subscriptionsRemote.hasLive(
        body.tenantId,
        body.customerId,
      );
      return { data: { hasLive } };
    }

    const count = await this.prisma.subscription.count({
      where: {
        tenantId: body.tenantId,
        customerId: body.customerId,
        status: { in: LIVE_SUBSCRIPTION_STATUSES },
        ...notDeleted(),
      },
    });

    return { data: { hasLive: count > 0 } };
  }
}
