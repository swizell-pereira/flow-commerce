import { BadRequestException, Injectable } from '@nestjs/common';
import { MembershipPlan, Prisma } from '@prisma/client';
import { ErrorCode } from '../../../common/constants/error-codes';
import { calculatePayableAmount } from '../../../common/utils/money.util';
import type { SubscriptionPricingSnapshot } from '../types/subscription.types';

export interface SnapshotInput {
  plan: MembershipPlan;
  includeJoiningFee: boolean;
}

@Injectable()
export class SubscriptionPricingService {
  /**
   * Copy plan pricing onto the subscription so later plan edits do not
   * rewrite historical terms. Joining fee applies on initial purchase only.
   */
  snapshotFromPlan(input: SnapshotInput): {
    planPrice: Prisma.Decimal;
    joiningFee: Prisma.Decimal;
    taxPercentage: Prisma.Decimal;
    amountPaid: Prisma.Decimal;
    currency: string;
  } {
    const planPrice = new Prisma.Decimal(input.plan.price.toString());
    const joiningFee = input.includeJoiningFee
      ? new Prisma.Decimal(input.plan.joiningFee.toString())
      : new Prisma.Decimal(0);
    const taxPercentage = new Prisma.Decimal(
      input.plan.taxPercentage.toString(),
    );

    if (planPrice.lt(0) || joiningFee.lt(0) || taxPercentage.lt(0)) {
      throw new BadRequestException({
        message: 'Invalid plan pricing for subscription',
        errorCode: ErrorCode.MEMBERSHIP_PLAN_INVALID_PRICE,
      });
    }

    return {
      planPrice,
      joiningFee,
      taxPercentage,
      amountPaid: calculatePayableAmount(planPrice, joiningFee, taxPercentage),
      currency: input.plan.currency.toUpperCase(),
    };
  }

  toResponseStrings(snapshot: {
    planPrice: Prisma.Decimal;
    joiningFee: Prisma.Decimal;
    taxPercentage: Prisma.Decimal;
    amountPaid: Prisma.Decimal;
    currency: string;
  }): SubscriptionPricingSnapshot {
    return {
      planPrice: snapshot.planPrice.toString(),
      joiningFee: snapshot.joiningFee.toString(),
      taxPercentage: snapshot.taxPercentage.toString(),
      amountPaid: snapshot.amountPaid.toString(),
      currency: snapshot.currency,
    };
  }

  isUpgrade(
    currentPlanPrice: Prisma.Decimal,
    targetPlanPrice: Prisma.Decimal,
  ): boolean {
    return targetPlanPrice.gt(currentPlanPrice);
  }

  isDowngrade(
    currentPlanPrice: Prisma.Decimal,
    targetPlanPrice: Prisma.Decimal,
  ): boolean {
    return targetPlanPrice.lt(currentPlanPrice);
  }
}
