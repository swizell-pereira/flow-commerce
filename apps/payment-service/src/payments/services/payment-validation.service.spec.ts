import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PaymentStatus } from '@prisma/client';
import { PaymentValidationService } from './payment-validation.service';
import {
  SubscriptionSnapshot,
  SubscriptionStatus,
} from '../../subscription/subscription.types';

describe('PaymentValidationService', () => {
  const tenantId = '11111111-1111-1111-1111-111111111111';
  const subscriptionId = '22222222-2222-2222-2222-222222222222';

  const subscription: SubscriptionSnapshot = {
    id: subscriptionId,
    customerId: '33333333-3333-3333-3333-333333333333',
    status: SubscriptionStatus.ACTIVE,
    amountPaid: '1280',
    planPrice: '1000',
    taxPercentage: 18,
    currency: 'INR',
    customer: {
      firstName: 'Jane',
      lastName: 'Doe',
      email: 'jane@example.com',
    },
  };

  it('accepts total matching snapshot minus discount', () => {
    const subscriptions = {
      getSubscriptionSnapshot: jest.fn(),
    };
    const service = new PaymentValidationService(
      {} as never,
      subscriptions as never,
    );

    expect(() =>
      service.assertAmountMatchesSnapshot(
        subscription,
        new Prisma.Decimal('1180'),
        new Prisma.Decimal('100'),
      ),
    ).not.toThrow();
  });

  it('rejects amount mismatch', () => {
    const subscriptions = {
      getSubscriptionSnapshot: jest.fn(),
    };
    const service = new PaymentValidationService(
      {} as never,
      subscriptions as never,
    );

    expect(() =>
      service.assertAmountMatchesSnapshot(
        subscription,
        new Prisma.Decimal('999'),
        new Prisma.Decimal(0),
      ),
    ).toThrow(BadRequestException);
  });

  it('fetches subscription via client and rejects cancelled', async () => {
    const subscriptions = {
      getSubscriptionSnapshot: jest.fn().mockResolvedValue({
        ...subscription,
        status: SubscriptionStatus.CANCELLED,
      }),
    };
    const service = new PaymentValidationService(
      {} as never,
      subscriptions as never,
    );

    const snapshot = await service.getSubscriptionOrThrow(
      tenantId,
      subscriptionId,
    );
    expect(subscriptions.getSubscriptionSnapshot).toHaveBeenCalledWith(
      tenantId,
      subscriptionId,
    );
    expect(() => service.assertPayableSubscription(snapshot)).toThrow(
      BadRequestException,
    );
  });

  it('allows PENDING → VOIDED transition', () => {
    const service = new PaymentValidationService({} as never, {} as never);
    expect(() =>
      service.assertTransition(PaymentStatus.PENDING, PaymentStatus.VOIDED),
    ).not.toThrow();
  });
});

describe('PaymentProcessingService subscription integration', () => {
  const tenantId = '11111111-1111-1111-1111-111111111111';
  const subscriptionId = '22222222-2222-2222-2222-222222222222';

  it('propagates SUBSCRIPTION_NOT_FOUND from client', async () => {
    const subscriptions = {
      getSubscriptionSnapshot: jest.fn().mockRejectedValue(
        new NotFoundException({
          message: 'Subscription not found',
          errorCode: 'SUBSCRIPTION_NOT_FOUND',
        }),
      ),
    };
    const validation = new PaymentValidationService(
      {} as never,
      subscriptions as never,
    );

    await expect(
      validation.getSubscriptionOrThrow(tenantId, subscriptionId),
    ).rejects.toThrow(NotFoundException);
  });
});
