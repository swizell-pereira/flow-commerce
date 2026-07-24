import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  AccessDenialReason,
  AccessStatus,
  CustomerStatus,
  MembershipPlanStatus,
  SubscriptionStatus,
} from '@prisma/client';
import { AttendanceAccessPolicy } from '../policies/attendance-access.policy';
import { AccessControlService } from './access-control.service';
import { AttendanceValidationService } from './attendance-validation.service';

describe('AttendanceValidationService', () => {
  const tenantId = 'tenant-1';
  const customerId = 'cust-1';
  const disabledSubscriptionsRemote = { isEnabled: () => false } as never;
  const disabledCustomersRemote = { isEnabled: () => false } as never;

  function newValidationService(prisma: unknown) {
    return new AttendanceValidationService(
      prisma as never,
      disabledSubscriptionsRemote,
      disabledCustomersRemote,
    );
  }

  function buildPrisma(overrides: Record<string, unknown> = {}) {
    return {
      customer: {
        findFirst: jest.fn().mockResolvedValue({
          id: customerId,
          tenantId,
          status: CustomerStatus.ACTIVE,
          deletedAt: null,
        }),
      },
      attendance: {
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
      },
      subscription: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'sub-1',
            status: SubscriptionStatus.ACTIVE,
            endDate: new Date('2099-01-01'),
            membershipPlan: {
              status: MembershipPlanStatus.ACTIVE,
              deletedAt: null,
              maxVisitsPerDay: 2,
              maxActiveMembers: null,
            },
          },
        ]),
        findFirst: jest.fn(),
      },
      ...overrides,
    };
  }

  it('allows valid ACTIVE member', async () => {
    const prisma = buildPrisma();
    const validation = newValidationService(prisma);
    const result = await validation.evaluateCheckInAccess(tenantId, customerId);
    expect(result.allowed).toBe(true);
  });

  it('denies inactive customer', async () => {
    const prisma = buildPrisma({
      customer: {
        findFirst: jest.fn().mockResolvedValue({
          id: customerId,
          status: CustomerStatus.INACTIVE,
        }),
      },
    });
    const validation = newValidationService(prisma);
    const result = await validation.evaluateCheckInAccess(tenantId, customerId);
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reason).toBe(AccessDenialReason.CUSTOMER_INACTIVE);
    }
  });

  it('denies already checked in', async () => {
    const prisma = buildPrisma({
      attendance: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'att-1',
          subscriptionId: 'sub-1',
          accessStatus: AccessStatus.ALLOWED,
          checkOutTime: null,
        }),
        count: jest.fn(),
      },
    });
    const validation = newValidationService(prisma);
    const result = await validation.evaluateCheckInAccess(tenantId, customerId);
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reason).toBe(AccessDenialReason.ALREADY_CHECKED_IN);
    }
  });

  it('denies visit limit reached', async () => {
    const prisma = buildPrisma({
      attendance: {
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(2),
      },
    });
    const validation = newValidationService(prisma);
    const result = await validation.evaluateCheckInAccess(tenantId, customerId);
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reason).toBe(AccessDenialReason.VISIT_LIMIT_REACHED);
    }
  });

  it('denies frozen subscription', async () => {
    const prisma = buildPrisma({
      subscription: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest
          .fn()
          .mockResolvedValueOnce({ id: 'sub-frozen' }) // frozen
          .mockResolvedValue(null),
      },
    });
    const validation = newValidationService(prisma);
    const result = await validation.evaluateCheckInAccess(tenantId, customerId);
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reason).toBe(AccessDenialReason.SUBSCRIPTION_FROZEN);
    }
  });

  it('throws when customer missing', async () => {
    const prisma = buildPrisma({
      customer: { findFirst: jest.fn().mockResolvedValue(null) },
    });
    const validation = newValidationService(prisma);
    await expect(
      validation.evaluateCheckInAccess(tenantId, customerId),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('AttendanceAccessPolicy', () => {
  it('allows STAFF', () => {
    const policy = new AttendanceAccessPolicy();
    expect(() =>
      policy.assertCanOperate({
        id: 'u',
        tenantId: 't',
        role: 'STAFF',
      } as never),
    ).not.toThrow();
  });
});

describe('AccessControlService denial persistence', () => {
  it('persists DENIED attendance before throwing', async () => {
    const deniedRow = {
      id: 'att-denied',
      tenantId: 't1',
      customerId: 'c1',
      subscriptionId: null,
      checkInTime: new Date(),
      checkOutTime: null,
      accessStatus: AccessStatus.DENIED,
      denialReason: AccessDenialReason.NO_ACTIVE_SUBSCRIPTION,
      attendedBy: 'u1',
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: 'u1',
      updatedBy: 'u1',
    };

    const prisma = {
      $transaction: jest.fn(async (fn: (tx: unknown) => unknown) =>
        fn({
          attendance: { create: jest.fn().mockResolvedValue(deniedRow) },
          attendanceEvent: { create: jest.fn() },
        }),
      ),
    };

    const validation = {
      evaluateCheckInAccess: jest.fn().mockResolvedValue({
        allowed: false,
        reason: AccessDenialReason.NO_ACTIVE_SUBSCRIPTION,
        customer: { id: 'c1' },
        subscriptionId: null,
      }),
      findOpenCheckIn: jest.fn(),
    };

    const service = new AccessControlService(
      prisma as never,
      validation as never,
      { publish: jest.fn().mockResolvedValue(undefined) } as never,
    );

    await expect(
      service.checkIn(
        { id: 'u1', tenantId: 't1', role: 'OWNER' } as never,
        { customerId: 'c1' },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.$transaction).toHaveBeenCalled();
  });
});
