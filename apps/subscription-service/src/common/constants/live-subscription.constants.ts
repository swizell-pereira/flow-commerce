import { SubscriptionStatus } from '@prisma/client';

/**
 * Subscription statuses that block a second concurrent membership purchase,
 * count toward plan capacity, and block membership plan soft-delete.
 */
export const LIVE_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = [
  SubscriptionStatus.PENDING,
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.FROZEN,
];
