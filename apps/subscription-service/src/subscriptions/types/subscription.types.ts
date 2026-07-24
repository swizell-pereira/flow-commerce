import { SubscriptionStatus } from '@prisma/client';

export interface SubscriptionPricingSnapshot {
  planPrice: string;
  joiningFee: string;
  taxPercentage: string;
  amountPaid: string;
  currency: string;
}

export interface FreezeContext {
  freezeDaysRemaining: number;
  freezeDaysUsedYear: number;
  freezeUsageYear: number;
}

export type SubscriptionStatusTransition = {
  from: SubscriptionStatus;
  to: SubscriptionStatus;
};
