import { AccessDenialReason } from '@prisma/client';
import { AttendanceValidationService } from './attendance-validation.service';

describe('AttendanceValidationService', () => {
  const tenantId = '11111111-1111-1111-1111-111111111111';
  const customerId = '22222222-2222-2222-2222-222222222222';

  it('denies when already checked in (local open visit)', async () => {
    const prisma = {
      attendance: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'att-1',
          subscriptionId: 'sub-1',
        }),
        count: jest.fn(),
      },
    };
    const eligibility = {
      evaluateSubscriptionAccess: jest.fn().mockResolvedValue({
        allowed: true,
        customer: {
          id: customerId,
          status: 'ACTIVE',
          firstName: 'A',
          lastName: 'B',
          email: 'a@b.com',
        },
        subscription: {
          id: 'sub-1',
          endDate: new Date(Date.now() + 86400000).toISOString(),
          membershipPlanId: 'plan-1',
          membershipPlan: {
            id: 'plan-1',
            status: 'ACTIVE',
            maxVisitsPerDay: null,
            maxActiveMembers: null,
            deletedAt: null,
          },
        },
      }),
    };

    const service = new AttendanceValidationService(
      prisma as never,
      eligibility as never,
    );

    const result = await service.evaluateCheckInAccess(tenantId, customerId);
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reason).toBe(AccessDenialReason.ALREADY_CHECKED_IN);
    }
  });

  it('allows when remote eligibility passes and no local blockers', async () => {
    const prisma = {
      attendance: {
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    const eligibility = {
      evaluateSubscriptionAccess: jest.fn().mockResolvedValue({
        allowed: true,
        customer: {
          id: customerId,
          status: 'ACTIVE',
          firstName: 'A',
          lastName: 'B',
          email: 'a@b.com',
        },
        subscription: {
          id: 'sub-1',
          endDate: new Date(Date.now() + 86400000).toISOString(),
          membershipPlanId: 'plan-1',
          membershipPlan: {
            id: 'plan-1',
            status: 'ACTIVE',
            maxVisitsPerDay: null,
            maxActiveMembers: null,
            deletedAt: null,
          },
        },
      }),
    };

    const service = new AttendanceValidationService(
      prisma as never,
      eligibility as never,
    );

    const result = await service.evaluateCheckInAccess(tenantId, customerId);
    expect(result.allowed).toBe(true);
  });
});
