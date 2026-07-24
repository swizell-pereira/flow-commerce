import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../../database/prisma.service';
import { DashboardOverviewService } from './dashboard-overview.service';

describe('DashboardOverviewService', () => {
  let service: DashboardOverviewService;
  let prisma: {
    customer: { count: jest.Mock };
    membershipPlan: { count: jest.Mock };
    subscription: { count: jest.Mock };
    payment: { aggregate: jest.Mock };
    invoice: { count: jest.Mock; aggregate: jest.Mock };
    attendance: { count: jest.Mock };
  };

  beforeEach(async () => {
    prisma = {
      customer: { count: jest.fn() },
      membershipPlan: { count: jest.fn() },
      subscription: { count: jest.fn() },
      payment: { aggregate: jest.fn() },
      invoice: { count: jest.fn(), aggregate: jest.fn() },
      attendance: { count: jest.fn() },
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardOverviewService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(DashboardOverviewService);
  });

  function stubEmpty() {
    prisma.customer.count.mockResolvedValue(0);
    prisma.membershipPlan.count.mockResolvedValue(0);
    prisma.subscription.count.mockResolvedValue(0);
    prisma.payment.aggregate.mockResolvedValue({
      _sum: { totalAmount: null },
    });
    prisma.invoice.count.mockResolvedValue(0);
    prisma.invoice.aggregate.mockResolvedValue({
      _sum: { totalAmount: null },
    });
    prisma.attendance.count.mockResolvedValue(0);
  }

  it('maps empty aggregates to zero metrics', async () => {
    stubEmpty();
    const result = await service.getOverview('t1', 'Asia/Kolkata');
    expect(result.totalCustomers).toBe(0);
    expect(result.monthlyRevenue).toBe('0');
    expect(result.yearlyRevenue).toBe('0');
    expect(result.averageDailyAttendance).toBe(0);
    expect(result.timezone).toBe('Asia/Kolkata');
  });

  it('computes average daily attendance from last 30 days', async () => {
    stubEmpty();
    prisma.customer.count
      .mockResolvedValueOnce(10)
      .mockResolvedValueOnce(8)
      .mockResolvedValueOnce(2);
    prisma.membershipPlan.count
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(2);
    prisma.subscription.count
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(0);
    prisma.payment.aggregate
      .mockResolvedValueOnce({
        _sum: { totalAmount: { toString: () => '100' } },
      })
      .mockResolvedValueOnce({
        _sum: { totalAmount: { toString: () => '1200' } },
      });
    prisma.invoice.count.mockResolvedValue(2);
    prisma.invoice.aggregate.mockResolvedValue({
      _sum: { totalAmount: { toString: () => '50' } },
    });
    prisma.attendance.count
      .mockResolvedValueOnce(4)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(90);

    const result = await service.getOverview('t1', 'UTC');
    expect(result.averageDailyAttendance).toBe(3);
    expect(result.monthlyRevenue).toBe('100');
    expect(result.todaysCheckIns).toBe(4);
    expect(result.membersCurrentlyInside).toBe(2);
  });

  it('scopes every query by tenantId', async () => {
    stubEmpty();
    await service.getOverview('tenant-x', 'UTC');
    for (const call of prisma.customer.count.mock.calls) {
      expect(call[0].where.tenantId).toBe('tenant-x');
    }
  });
});
