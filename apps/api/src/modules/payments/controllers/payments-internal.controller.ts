import { Body, Controller, NotFoundException, Post, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { ErrorCode } from '../../../common/constants/error-codes';
import { Public } from '../../../common/decorators/public.decorator';
import { InternalApiKeyGuard } from '../../../common/guards/internal-api-key.guard';
import { notDeleted } from '../../../common/utils/prisma-query.util';
import { PrismaService } from '../../../database/prisma.service';
import { SubscriptionsRemoteClient } from '../../subscriptions/services/subscriptions-remote.client';

class SubscriptionSnapshotRequestDto {
  @IsUUID()
  tenantId!: string;

  @IsUUID()
  subscriptionId!: string;
}

/**
 * Internal API for payment-service subscription money snapshots.
 *
 * Dual-mode: proxies to subscription-service when SUBSCRIPTION_SERVICE_URL
 * is set (subscription-service owns the Subscription table); otherwise
 * reads local Prisma data.
 */
@ApiExcludeController()
@Controller('internal/payments')
@Public()
@UseGuards(InternalApiKeyGuard)
export class PaymentsInternalController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptionsRemote: SubscriptionsRemoteClient,
  ) {}

  @Post('subscription-snapshot')
  async subscriptionSnapshot(@Body() body: SubscriptionSnapshotRequestDto) {
    if (this.subscriptionsRemote.isEnabled()) {
      const snapshot = await this.subscriptionsRemote.snapshot(
        body.tenantId,
        body.subscriptionId,
      );
      return { data: snapshot };
    }

    const subscription = await this.prisma.subscription.findFirst({
      where: {
        id: body.subscriptionId,
        tenantId: body.tenantId,
        ...notDeleted(),
      },
      include: {
        customer: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
    });

    if (!subscription) {
      throw new NotFoundException({
        message: 'Subscription not found',
        errorCode: ErrorCode.SUBSCRIPTION_NOT_FOUND,
      });
    }

    return {
      data: {
        id: subscription.id,
        customerId: subscription.customerId,
        status: subscription.status,
        amountPaid: subscription.amountPaid.toString(),
        planPrice: subscription.planPrice.toString(),
        taxPercentage: Number(subscription.taxPercentage.toString()),
        currency: subscription.currency,
        customer: {
          firstName: subscription.customer.firstName,
          lastName: subscription.customer.lastName,
          email: subscription.customer.email,
        },
      },
    };
  }
}
