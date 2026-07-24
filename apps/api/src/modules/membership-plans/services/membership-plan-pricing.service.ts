import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ErrorCode } from '../../../common/constants/error-codes';
import { calculatePayableAmount } from '../../../common/utils/money.util';

export interface PlanPricingInput {
  price: number;
  joiningFee?: number;
  taxPercentage?: number;
}

export interface NormalizedPlanPricing {
  price: Prisma.Decimal;
  joiningFee: Prisma.Decimal;
  taxPercentage: Prisma.Decimal;
}

@Injectable()
export class MembershipPlanPricingService {
  normalize(input: PlanPricingInput): NormalizedPlanPricing {
    if (input.price < 0) {
      throw new BadRequestException({
        message: 'Price must be greater than or equal to zero',
        errorCode: ErrorCode.MEMBERSHIP_PLAN_INVALID_PRICE,
      });
    }

    const joiningFee = input.joiningFee ?? 0;
    if (joiningFee < 0) {
      throw new BadRequestException({
        message: 'Joining fee must be greater than or equal to zero',
        errorCode: ErrorCode.MEMBERSHIP_PLAN_INVALID_PRICE,
      });
    }

    const taxPercentage = input.taxPercentage ?? 0;
    if (taxPercentage < 0 || taxPercentage > 100) {
      throw new BadRequestException({
        message: 'Tax percentage must be between 0 and 100',
        errorCode: ErrorCode.MEMBERSHIP_PLAN_INVALID_PRICE,
      });
    }

    return {
      price: new Prisma.Decimal(input.price.toFixed(2)),
      joiningFee: new Prisma.Decimal(joiningFee.toFixed(2)),
      taxPercentage: new Prisma.Decimal(taxPercentage.toFixed(2)),
    };
  }

  calculatePayableAmount(pricing: NormalizedPlanPricing): Prisma.Decimal {
    return calculatePayableAmount(
      pricing.price,
      pricing.joiningFee,
      pricing.taxPercentage,
    );
  }
}
