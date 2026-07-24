import { MembershipPlan } from '@prisma/client';
import { decimalToString } from '../../../common/utils/decimal.util';
import { MembershipPlanResponseDto } from '../dto/membership-plan-response.dto';

type SafePlan = Omit<MembershipPlan, 'createdBy' | 'updatedBy' | 'deletedAt'>;

export function toMembershipPlanResponseDto(
  plan: SafePlan,
): MembershipPlanResponseDto {
  return {
    id: plan.id,
    tenantId: plan.tenantId,
    name: plan.name,
    description: plan.description,
    duration: plan.duration,
    durationUnit: plan.durationUnit,
    price: decimalToString(plan.price),
    joiningFee: decimalToString(plan.joiningFee),
    currency: plan.currency,
    status: plan.status,
    maxVisitsPerDay: plan.maxVisitsPerDay,
    maxActiveMembers: plan.maxActiveMembers,
    freezeAllowed: plan.freezeAllowed,
    freezeDaysPerYear: plan.freezeDaysPerYear,
    cancellationNoticeDays: plan.cancellationNoticeDays,
    taxPercentage: decimalToString(plan.taxPercentage),
    displayOrder: plan.displayOrder,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
  };
}
