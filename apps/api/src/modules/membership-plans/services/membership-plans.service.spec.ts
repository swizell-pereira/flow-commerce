import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  DurationUnit,
  MembershipPlanStatus,
  UserRole,
} from '@prisma/client';
import { Prisma } from '@prisma/client';
import { ErrorCode } from '../../../common/constants/error-codes';
import { DomainEventBus } from '../../../common/events/domain-event.bus';
import { SortOrder } from '../../../common/dto/page-options.dto';
import { PrismaService } from '../../../database/prisma.service';
import { MembershipPlanAccessPolicy } from '../policies/membership-plan-access.policy';
import { MembershipPlanPricingService } from './membership-plan-pricing.service';
import { MembershipPlanSearchService } from './membership-plan-search.service';
import { MembershipPlansRemoteClient } from './membership-plans-remote.client';
import { MembershipPlanValidationService } from './membership-plan-validation.service';
import { MembershipPlansService } from './membership-plans.service';

describe('MembershipPlansService', () => {
  let service: MembershipPlansService;
  let prisma: {
    membershipPlan: {
      create: jest.Mock;
      update: jest.Mock;
      findFirst: jest.Mock;
      count: jest.Mock;
      findMany: jest.Mock;
    };
    subscription: { count: jest.Mock };
    $transaction: jest.Mock;
  };

  const owner = {
    id: 'owner-1',
    tenantId: 'tenant-1',
    role: UserRole.OWNER,
    email: 'owner@example.com',
    firstName: 'Own',
    lastName: 'Er',
    tokenVersion: 0,
    isActive: true,
  };

  const plan = {
    id: 'plan-1',
    tenantId: 'tenant-1',
    name: 'Gold Monthly',
    description: null,
    duration: 1,
    durationUnit: DurationUnit.MONTH,
    price: new Prisma.Decimal('999.00'),
    joiningFee: new Prisma.Decimal('0.00'),
    currency: 'INR',
    status: MembershipPlanStatus.ACTIVE,
    maxVisitsPerDay: null,
    maxActiveMembers: null,
    freezeAllowed: false,
    freezeDaysPerYear: 0,
    cancellationNoticeDays: 0,
    taxPercentage: new Prisma.Decimal('0.00'),
    displayOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: 'owner-1',
    updatedBy: 'owner-1',
    deletedAt: null,
  };

  beforeEach(async () => {
    prisma = {
      membershipPlan: {
        create: jest.fn(),
        update: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        findMany: jest.fn(),
      },
      subscription: { count: jest.fn() },
      $transaction: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MembershipPlansService,
        MembershipPlanValidationService,
        MembershipPlanPricingService,
        MembershipPlanSearchService,
        MembershipPlanAccessPolicy,
        { provide: PrismaService, useValue: prisma },
        {
          provide: DomainEventBus,
          useValue: { publish: jest.fn().mockResolvedValue(undefined) },
        },
        {
          provide: MembershipPlansRemoteClient,
          useValue: { isEnabled: () => false },
        },
      ],
    }).compile();

    service = module.get(MembershipPlansService);
    jest.clearAllMocks();
  });

  it('creates a plan', async () => {
    prisma.membershipPlan.findFirst.mockResolvedValue(null);
    prisma.membershipPlan.create.mockResolvedValue(plan);

    const result = await service.create(owner as never, {
      name: 'Gold Monthly',
      duration: 1,
      durationUnit: DurationUnit.MONTH,
      price: 999,
    });

    expect(result.name).toBe('Gold Monthly');
    expect(result.price).toBe('999');
  });

  it('rejects duplicate names', async () => {
    prisma.membershipPlan.findFirst.mockResolvedValue(plan);

    await expect(
      service.create(owner as never, {
        name: 'Gold Monthly',
        duration: 1,
        durationUnit: DurationUnit.MONTH,
        price: 999,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects negative prices via pricing service', async () => {
    prisma.membershipPlan.findFirst.mockResolvedValue(null);

    await expect(
      service.create(owner as never, {
        name: 'Bad',
        duration: 1,
        durationUnit: DurationUnit.MONTH,
        price: -1,
      }),
    ).rejects.toMatchObject({
      response: { errorCode: ErrorCode.MEMBERSHIP_PLAN_INVALID_PRICE },
    });
  });

  it('returns not found', async () => {
    prisma.membershipPlan.findFirst.mockResolvedValue(null);
    await expect(
      service.findOne(owner as never, 'missing'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('blocks delete when in use', async () => {
    prisma.membershipPlan.findFirst.mockResolvedValue(plan);
    prisma.subscription.count.mockResolvedValue(2);

    await expect(
      service.softDelete(owner as never, 'plan-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('forbids STAFF from writing', async () => {
    await expect(
      service.create(
        { ...owner, role: UserRole.STAFF } as never,
        {
          name: 'Staff Plan',
          duration: 1,
          durationUnit: DurationUnit.MONTH,
          price: 100,
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('searches with pagination', async () => {
    prisma.$transaction.mockResolvedValue([1, [plan]]);

    const result = await service.findMany(owner as never, {
      page: 1,
      pageSize: 20,
      sortOrder: SortOrder.ASC,
      skip: 0,
      search: 'gold',
    });

    expect(result.data).toHaveLength(1);
    expect(result.meta.total).toBe(1);
  });
});

describe('MembershipPlanPricingService', () => {
  const pricing = new MembershipPlanPricingService();

  it('calculates payable with tax and joining fee', () => {
    const normalized = pricing.normalize({
      price: 100,
      joiningFee: 50,
      taxPercentage: 18,
    });
    expect(pricing.calculatePayableAmount(normalized).toString()).toBe('168');
  });
});
