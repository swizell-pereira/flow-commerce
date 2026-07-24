import { DashboardProjector } from './dashboard.projector';
import { DOMAIN_EVENTS } from '../../messaging/domain-events';

describe('DashboardProjector', () => {
  const tenantId = '11111111-1111-1111-1111-111111111111';

  function mockPrisma() {
    return {
      tenantProjection: {
        upsert: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockResolvedValue({}),
        findUnique: jest.fn().mockResolvedValue({ timezone: 'UTC' }),
      },
      tenantCounters: {
        upsert: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockResolvedValue({}),
      },
      customerFact: {
        upsert: jest.fn().mockResolvedValue({}),
        findUnique: jest.fn().mockResolvedValue(null),
      },
      paymentFact: {
        create: jest.fn().mockResolvedValue({}),
      },
      attendanceFact: {
        create: jest.fn().mockResolvedValue({}),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      membershipPlanFact: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue({}),
      },
      subscriptionFact: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue({}),
      },
      subscriptionLifecycleFact: {
        create: jest.fn().mockResolvedValue({}),
      },
    };
  }

  it('projects payment.succeeded into PaymentFact', async () => {
    const prisma = mockPrisma();
    const projector = new DashboardProjector(prisma as never);

    await projector.apply({
      eventId: 'evt-1',
      type: DOMAIN_EVENTS.PAYMENT_SUCCEEDED,
      tenantId,
      occurredAt: new Date().toISOString(),
      data: {
        paymentId: '22222222-2222-2222-2222-222222222222',
        totalAmount: '1500.00',
        currency: 'INR',
        paymentMethod: 'CASH',
        purpose: 'PURCHASE',
        paidAt: new Date().toISOString(),
      },
    });

    expect(prisma.paymentFact.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tenantId,
          paymentMethod: 'CASH',
          sourceEventId: 'evt-1',
        }),
      }),
    );
  });

  it('increments customer counters on customer.created', async () => {
    const prisma = mockPrisma();
    const projector = new DashboardProjector(prisma as never);

    await projector.apply({
      eventId: 'evt-2',
      type: DOMAIN_EVENTS.CUSTOMER_CREATED,
      tenantId,
      occurredAt: new Date().toISOString(),
      data: {
        customerId: '33333333-3333-3333-3333-333333333333',
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
      },
    });

    expect(prisma.tenantCounters.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tenantId },
        data: expect.objectContaining({
          totalCustomers: { increment: 1 },
          activeCustomers: { increment: 1 },
        }),
      }),
    );
  });
});
