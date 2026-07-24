import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../../database/prisma.service';
import { RedisService } from '../../../infrastructure/redis/redis.service';
import { DashboardAccessPolicy } from '../policies/dashboard-access.policy';
import { AttendanceAnalyticsService } from './attendance-analytics.service';
import { DashboardContextService } from './dashboard-context.service';
import { DashboardOverviewService } from './dashboard-overview.service';
import { DashboardRemoteClient } from './dashboard-remote.client';
import { DashboardService } from './dashboard.service';
import { MemberAnalyticsService } from './member-analytics.service';
import { RevenueAnalyticsService } from './revenue-analytics.service';
import { SubscriptionAnalyticsService } from './subscription-analytics.service';

describe('DashboardService', () => {
  let service: DashboardService;
  const overview = { getOverview: jest.fn() };
  const revenue = { getRevenue: jest.fn() };
  const members = { getMembers: jest.fn() };
  const attendance = { getAttendance: jest.fn() };
  const subscriptions = { getSubscriptions: jest.fn() };
  const context = {
    getTenantTimezone: jest.fn().mockResolvedValue('Asia/Kolkata'),
  };

  const owner = {
    id: 'u1',
    tenantId: 't1',
    role: UserRole.OWNER,
    email: 'o@x.com',
    tokenVersion: 0,
    firstName: 'O',
    lastName: 'Wner',
    isActive: true,
  };
  const staff = { ...owner, role: UserRole.STAFF, id: 'u2' };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        DashboardAccessPolicy,
        { provide: DashboardContextService, useValue: context },
        { provide: DashboardOverviewService, useValue: overview },
        { provide: RevenueAnalyticsService, useValue: revenue },
        { provide: MemberAnalyticsService, useValue: members },
        { provide: AttendanceAnalyticsService, useValue: attendance },
        { provide: SubscriptionAnalyticsService, useValue: subscriptions },
        {
          provide: RedisService,
          useValue: {
            getJson: jest.fn().mockResolvedValue(null),
            setJson: jest.fn(),
          },
        },
        {
          provide: DashboardRemoteClient,
          useValue: { isEnabled: () => false },
        },
        { provide: PrismaService, useValue: {} },
      ],
    }).compile();
    service = module.get(DashboardService);
  });

  it('allows staff on overview', async () => {
    overview.getOverview.mockResolvedValue({ totalCustomers: 0 });
    await service.getOverview(staff);
    expect(overview.getOverview).toHaveBeenCalledWith('t1', 'Asia/Kolkata');
  });

  it('forbids staff on revenue', async () => {
    await expect(service.getRevenue(staff, {})).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(revenue.getRevenue).not.toHaveBeenCalled();
  });

  it('allows owner on revenue', async () => {
    revenue.getRevenue.mockResolvedValue({ totalRevenue: '0' });
    await service.getRevenue(owner, { preset: 'today' as never });
    expect(revenue.getRevenue).toHaveBeenCalled();
  });

  it('forbids staff on subscriptions', async () => {
    await expect(service.getSubscriptions(staff, {})).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
