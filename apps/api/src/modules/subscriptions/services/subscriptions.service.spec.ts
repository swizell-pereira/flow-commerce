import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  DurationUnit,
  MembershipPlanStatus,
  SubscriptionStatus,
} from '@prisma/client';
import { SubscriptionAccessPolicy } from '../policies/subscription-access.policy';
import { SubscriptionLifecycleService } from './subscription-lifecycle.service';
import { SubscriptionPricingService } from './subscription-pricing.service';
import { SubscriptionSearchService } from './subscription-search.service';
import { SubscriptionValidationService } from './subscription-validation.service';
import { SubscriptionsService } from './subscriptions.service';

describe('SubscriptionsService', () => {
  const tenantId = 'tenant-1';
  const actor = {
    id: 'user-1',
    tenantId,
    role: 'OWNER',
    email: 'owner@example.com',
    tokenVersion: 1,
  } as const;

  const plan = {
    id: 'plan-1',
    tenantId,
    name: 'Gold',
    duration: 1,
    durationUnit: DurationUnit.MONTH,
    price: { toString: () => '1000' },
    joiningFee: { toString: () => '100' },
    taxPercentage: { toString: () => '18' },
    currency: 'INR',
    status: MembershipPlanStatus.ACTIVE,
    freezeAllowed: true,
    freezeDaysPerYear: 14,
    maxActiveMembers: null,
  };

  let prisma: {
    subscription: {
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      count: jest.Mock;
    };
    subscriptionLifecycleEvent: { create: jest.Mock };
    membershipPlan: { findFirst: jest.Mock };
    customer: { findFirst: jest.Mock };
    $transaction: jest.Mock;
  };
  let validation: SubscriptionValidationService;
  let pricing: SubscriptionPricingService;
  let search: SubscriptionSearchService;
  let lifecycle: SubscriptionLifecycleService;
  let accessPolicy: SubscriptionAccessPolicy;
  let service: SubscriptionsService;

  beforeEach(() => {
    prisma = {
      subscription: {
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
      },
      subscriptionLifecycleEvent: { create: jest.fn() },
      membershipPlan: { findFirst: jest.fn() },
      customer: { findFirst: jest.fn() },
      $transaction: jest.fn(async (fn: (tx: unknown) => unknown) =>
        fn(prisma),
      ),
    };

    validation = new SubscriptionValidationService(prisma as never, {
      isEnabled: () => false,
    } as never);
    pricing = new SubscriptionPricingService();
    search = new SubscriptionSearchService(prisma as never);
    lifecycle = new SubscriptionLifecycleService(
      prisma as never,
      validation,
      pricing,
      { publish: jest.fn().mockResolvedValue(undefined) } as never,
    );
    accessPolicy = new SubscriptionAccessPolicy();
    service = new SubscriptionsService(
      prisma as never,
      accessPolicy,
      validation,
      search,
      lifecycle,
      { isEnabled: () => false } as never,
    );
  });

  it('creates a subscription with snapshotted pricing', async () => {
    jest.spyOn(validation, 'assertCustomerEligible').mockResolvedValue();
    jest.spyOn(validation, 'getUsablePlanOrThrow').mockResolvedValue(plan as never);
    jest.spyOn(validation, 'assertPlanHasCapacity').mockResolvedValue();

    const created = {
      id: 'sub-1',
      tenantId,
      customerId: 'cust-1',
      membershipPlanId: plan.id,
      status: SubscriptionStatus.ACTIVE,
      startDate: new Date('2026-07-01'),
      endDate: new Date('2026-08-01'),
      nextBillingDate: null,
      planPrice: '1000',
      joiningFee: '100',
      taxPercentage: '18',
      amountPaid: '1280',
      currency: 'INR',
      autoRenew: false,
      freezeStartDate: null,
      freezeEndDate: null,
      freezeDaysUsedYear: 0,
      freezeUsageYear: null,
      cancelledAt: null,
      cancellationReason: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    prisma.subscription.create.mockResolvedValue(created);

    const result = await service.create(actor as never, {
      customerId: 'cust-1',
      membershipPlanId: plan.id,
      startDate: '2026-07-01',
    });

    expect(result.amountPaid).toBe('1280');
    expect(prisma.subscriptionLifecycleEvent.create).toHaveBeenCalled();
  });

  it('rejects invalid freeze transition', async () => {
    prisma.subscription.findFirst.mockResolvedValue({
      id: 'sub-1',
      tenantId,
      status: SubscriptionStatus.CANCELLED,
      membershipPlanId: plan.id,
    });

    await expect(
      service.freeze(actor as never, 'sub-1', { days: 3 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects second active subscription for same customer', async () => {
    prisma.customer.findFirst.mockResolvedValue({
      id: 'cust-1',
      status: 'ACTIVE',
    });
    prisma.subscription.count.mockResolvedValue(1);

    await expect(
      validation.assertCustomerEligible(tenantId, 'cust-1'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('prices upgrade without joining fee', () => {
    const snapshot = pricing.snapshotFromPlan({
      plan: plan as never,
      includeJoiningFee: false,
    });
    expect(snapshot.joiningFee.toString()).toBe('0');
    expect(snapshot.amountPaid.toString()).toBe('1180');
  });

  it('detects upgrade vs downgrade by plan price', () => {
    const current = { toString: () => '1000' } as never;
    const higher = { toString: () => '1500' } as never;
    const lower = { toString: () => '500' } as never;
    // Prisma.Decimal-like comparison via service helpers needs Decimal
    const { Prisma } = jest.requireActual('@prisma/client');
    expect(
      pricing.isUpgrade(new Prisma.Decimal(1000), new Prisma.Decimal(1500)),
    ).toBe(true);
    expect(
      pricing.isDowngrade(new Prisma.Decimal(1000), new Prisma.Decimal(500)),
    ).toBe(true);
    void current;
    void higher;
    void lower;
  });

  it('blocks staff from manage operations via policy', () => {
    expect(() =>
      accessPolicy.assertCanManage({
        ...actor,
        role: 'STAFF',
      } as never),
    ).toThrow();
  });
});

describe('SubscriptionValidationService transitions', () => {
  const validation = new SubscriptionValidationService({} as never, {
    isEnabled: () => false,
  } as never);

  it('allows ACTIVE → FROZEN', () => {
    expect(() =>
      validation.assertTransition(
        SubscriptionStatus.ACTIVE,
        SubscriptionStatus.FROZEN,
      ),
    ).not.toThrow();
  });

  it('rejects CANCELLED → ACTIVE', () => {
    expect(() =>
      validation.assertTransition(
        SubscriptionStatus.CANCELLED,
        SubscriptionStatus.ACTIVE,
      ),
    ).toThrow(BadRequestException);
  });
});
