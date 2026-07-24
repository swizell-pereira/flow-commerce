import {
  SubscriptionLifecycleEventType,
  SubscriptionStatus,
} from '@prisma/client';
import { DOMAIN_EVENTS } from '../../messaging/domain-events';
import { PaymentSucceededListener } from './payment-succeeded.listener';

describe('PaymentSucceededListener', () => {
  let prisma: {
    subscriptionLifecycleEvent: { findFirst: jest.Mock; create: jest.Mock };
    subscription: { findFirst: jest.Mock; update: jest.Mock };
    $transaction: jest.Mock;
  };
  let events: { publish: jest.Mock };
  let listener: PaymentSucceededListener;

  const envelope = {
    eventId: 'evt-1',
    type: DOMAIN_EVENTS.PAYMENT_SUCCEEDED,
    tenantId: 'tenant-1',
    occurredAt: new Date().toISOString(),
    data: {
      paymentId: 'payment-1',
      subscriptionId: 'sub-1',
      customerId: 'cust-1',
      purpose: 'PURCHASE' as const,
      totalAmount: '1180',
      currency: 'INR',
      paymentMethod: 'CASH',
      paidAt: new Date().toISOString(),
      actorUserId: 'user-1',
    },
  };

  beforeEach(() => {
    prisma = {
      subscriptionLifecycleEvent: {
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      subscription: {
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(prisma)),
    };
    events = { publish: jest.fn().mockResolvedValue(undefined) };
    listener = new PaymentSucceededListener(prisma as never, events as never);
  });

  it('is idempotent when the paymentId was already applied', async () => {
    prisma.subscriptionLifecycleEvent.findFirst.mockResolvedValue({
      id: 'event-1',
    });

    await listener.handle(envelope);

    expect(prisma.subscription.findFirst).not.toHaveBeenCalled();
    expect(events.publish).not.toHaveBeenCalled();
  });

  it('activates a PENDING subscription and publishes subscription.activated', async () => {
    prisma.subscriptionLifecycleEvent.findFirst.mockResolvedValue(null);
    prisma.subscription.findFirst.mockResolvedValue({
      id: 'sub-1',
      tenantId: 'tenant-1',
      status: SubscriptionStatus.PENDING,
      membershipPlanId: 'plan-1',
      endDate: new Date('2026-08-01'),
      autoRenew: false,
      membershipPlan: { id: 'plan-1', name: 'Gold', duration: 1 },
    });

    await listener.handle(envelope);

    expect(prisma.subscription.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: SubscriptionStatus.ACTIVE }),
      }),
    );
    expect(prisma.subscriptionLifecycleEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: SubscriptionLifecycleEventType.ACTIVATED,
          metadata: { source: 'payment', paymentId: 'payment-1' },
        }),
      }),
    );
    expect(events.publish).toHaveBeenCalledWith(
      DOMAIN_EVENTS.SUBSCRIPTION_ACTIVATED,
      'tenant-1',
      expect.objectContaining({ subscriptionId: 'sub-1' }),
    );
  });

  it('does nothing when the subscription cannot be found', async () => {
    prisma.subscriptionLifecycleEvent.findFirst.mockResolvedValue(null);
    prisma.subscription.findFirst.mockResolvedValue(null);

    await listener.handle(envelope);

    expect(prisma.subscription.update).not.toHaveBeenCalled();
    expect(events.publish).not.toHaveBeenCalled();
  });
});
