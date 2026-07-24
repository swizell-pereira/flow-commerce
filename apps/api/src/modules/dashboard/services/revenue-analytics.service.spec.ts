import { Prisma } from '@prisma/client';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../../database/prisma.service';
import { RevenueAnalyticsService } from './revenue-analytics.service';

describe('RevenueAnalyticsService', () => {
  let service: RevenueAnalyticsService;
  let prisma: { payment: { findMany: jest.Mock } };

  beforeEach(async () => {
    prisma = { payment: { findMany: jest.fn() } };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RevenueAnalyticsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(RevenueAnalyticsService);
  });

  it('returns zeros for empty dataset', async () => {
    prisma.payment.findMany.mockResolvedValue([]);
    const result = await service.getRevenue('t1', 'Asia/Kolkata', {
      from: '2026-07-01',
      to: '2026-07-01',
    });
    expect(result.totalRevenue).toBe('0');
    expect(result.paymentCount).toBe(0);
    expect(result.timeline).toHaveLength(1);
    expect(result.timeline[0].date).toBe('2026-07-01');
  });

  it('nets refunds into total revenue and tracks refund stats', async () => {
    prisma.payment.findMany.mockResolvedValue([
      {
        totalAmount: new Prisma.Decimal('1000'),
        paymentMethod: 'CASH',
        purpose: 'PURCHASE',
        paidAt: new Date('2026-07-01T10:00:00.000Z'),
      },
      {
        totalAmount: new Prisma.Decimal('-200'),
        paymentMethod: 'CASH',
        purpose: 'REFUND',
        paidAt: new Date('2026-07-01T12:00:00.000Z'),
      },
    ]);

    const result = await service.getRevenue('t1', 'UTC', {
      from: '2026-07-01',
      to: '2026-07-01',
    });

    expect(result.totalRevenue).toBe('800');
    expect(result.refundCount).toBe(1);
    expect(result.refundAmount).toBe('200');
    expect(result.averagePayment).toBe('1000');
    expect(result.paymentCount).toBe(2);
  });

  it('scopes queries by tenantId', async () => {
    prisma.payment.findMany.mockResolvedValue([]);
    await service.getRevenue('tenant-a', 'UTC', {
      from: '2026-01-01',
      to: '2026-01-01',
    });
    expect(prisma.payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ tenantId: 'tenant-a' }),
      }),
    );
  });
});
