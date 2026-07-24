import { SubscriptionStatus } from '@prisma/client';

/**
 * Subscription statuses that block customer soft-delete and concurrent
 * membership purchase. Shared across customers, plans, and subscriptions.
 */
export const LIVE_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = [
  SubscriptionStatus.PENDING,
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.FROZEN,
];
