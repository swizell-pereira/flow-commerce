import { Test, TestingModule } from '@nestjs/testing';
import { NotificationChannel, NotificationStatus } from '@prisma/client';
import { NotificationService } from './notification.service';
import { PrismaService } from '../database/prisma.service';
import { DOMAIN_EVENTS } from '../messaging/domain-events';

describe('NotificationService', () => {
  let service: NotificationService;
  const prisma = {
    notification: {
      create: jest.fn(),
      update: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(NotificationService);
  });

  it('creates and stubs send for payment succeeded', async () => {
    prisma.notification.create.mockResolvedValue({
      id: 'n1',
      tenantId: 't1',
      templateKey: 'payment_succeeded',
      status: NotificationStatus.PENDING,
    });
    prisma.notification.update.mockResolvedValue({
      id: 'n1',
      tenantId: 't1',
      templateKey: 'payment_succeeded',
      status: NotificationStatus.SENT,
      channel: NotificationChannel.EMAIL,
    });

    const result = await service.enqueueFromEvent(
      {
        eventId: 'evt-1',
        type: DOMAIN_EVENTS.PAYMENT_SUCCEEDED,
        tenantId: 't1',
        occurredAt: new Date().toISOString(),
        data: { paymentId: 'p1', totalAmount: '100', currency: 'INR', customerId: 'c1' },
      },
      {
        templateKey: 'payment_succeeded',
        subject: 'Payment received',
        bodyPreview: 'ok',
        recipientHint: 'c1',
      },
    );

    expect(result?.status).toBe(NotificationStatus.SENT);
    expect(prisma.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tenantId: 't1',
          sourceEventId: 'evt-1',
          templateKey: 'payment_succeeded',
        }),
      }),
    );
  });

  it('lists by tenant only', async () => {
    prisma.notification.findMany.mockResolvedValue([]);
    await service.listByTenant('tenant-a', 10);
    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tenantId: 'tenant-a' },
      }),
    );
  });
});
