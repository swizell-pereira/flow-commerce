import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Customer, CustomerStatus } from '@prisma/client';
import { ErrorCode } from '../../../common/constants/error-codes';
import { LIVE_SUBSCRIPTION_STATUSES } from '../../../common/constants/live-subscription.constants';
import { notDeleted } from '../../../common/utils/prisma-query.util';
import { PrismaService } from '../../../database/prisma.service';
import { SubscriptionsRemoteClient } from '../../subscriptions/services/subscriptions-remote.client';

@Injectable()
export class CustomerValidationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptionsRemote: SubscriptionsRemoteClient,
  ) {}

  async assertEmailAvailable(
    tenantId: string,
    email: string,
    excludeCustomerId?: string,
  ): Promise<void> {
    const existing = await this.prisma.customer.findFirst({
      where: {
        tenantId,
        email: email.toLowerCase().trim(),
        ...notDeleted(),
        ...(excludeCustomerId ? { NOT: { id: excludeCustomerId } } : {}),
      },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException({
        message: 'Customer email already exists for this tenant',
        errorCode: ErrorCode.CUSTOMER_ALREADY_EXISTS,
      });
    }
  }

  async getActiveOrThrow(
    tenantId: string,
    customerId: string,
  ): Promise<Customer> {
    const customer = await this.prisma.customer.findFirst({
      where: {
        id: customerId,
        tenantId,
        ...notDeleted(),
      },
    });

    if (!customer) {
      throw new NotFoundException({
        message: 'Customer not found',
        errorCode: ErrorCode.CUSTOMER_NOT_FOUND,
      });
    }

    return customer;
  }

  async assertCanSoftDelete(
    tenantId: string,
    customerId: string,
  ): Promise<void> {
    const hasLive = this.subscriptionsRemote.isEnabled()
      ? await this.subscriptionsRemote.hasLive(tenantId, customerId)
      : (await this.prisma.subscription.count({
          where: {
            tenantId,
            customerId,
            status: { in: LIVE_SUBSCRIPTION_STATUSES },
            ...notDeleted(),
          },
        })) > 0;

    if (hasLive) {
      throw new BadRequestException({
        message: 'Customer has active subscriptions and cannot be deleted',
        errorCode: ErrorCode.CUSTOMER_HAS_ACTIVE_SUBSCRIPTIONS,
      });
    }
  }

  assertCustomerIsActive(customer: Customer): void {
    if (customer.status !== CustomerStatus.ACTIVE) {
      throw new BadRequestException({
        message: 'Customer must be ACTIVE',
        errorCode: ErrorCode.CUSTOMER_INACTIVE,
      });
    }
  }
}
