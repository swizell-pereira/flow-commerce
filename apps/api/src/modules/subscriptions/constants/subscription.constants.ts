import { SubscriptionStatus } from '@prisma/client';
import { LIVE_SUBSCRIPTION_STATUSES } from '../../../common/constants/live-subscription.constants';

export const SUBSCRIPTION_SORT_FIELDS = [
  'createdAt',
  'startDate',
  'endDate',
  'status',
  'amountPaid',
] as const;

export type SubscriptionSortField = (typeof SUBSCRIPTION_SORT_FIELDS)[number];

/**
 * Allowed status transitions for explicit API workflows.
 * EXPIRED is typically set by a future job; renew moves EXPIRED → ACTIVE.
 */
export const SUBSCRIPTION_TRANSITIONS: Record<
  SubscriptionStatus,
  readonly SubscriptionStatus[]
> = {
  [SubscriptionStatus.PENDING]: [
    SubscriptionStatus.ACTIVE,
    SubscriptionStatus.CANCELLED,
  ],
  [SubscriptionStatus.ACTIVE]: [
    SubscriptionStatus.FROZEN,
    SubscriptionStatus.EXPIRED,
    SubscriptionStatus.CANCELLED,
  ],
  [SubscriptionStatus.FROZEN]: [
    SubscriptionStatus.ACTIVE,
    SubscriptionStatus.CANCELLED,
  ],
  [SubscriptionStatus.EXPIRED]: [SubscriptionStatus.ACTIVE],
  [SubscriptionStatus.CANCELLED]: [],
};

/** Statuses that block a second concurrent membership for the same customer. */
export const CUSTOMER_BLOCKING_SUBSCRIPTION_STATUSES: SubscriptionStatus[] =
  LIVE_SUBSCRIPTION_STATUSES;

/** Statuses that count toward plan capacity (maxActiveMembers). */
export const PLAN_CAPACITY_STATUSES: SubscriptionStatus[] =
  LIVE_SUBSCRIPTION_STATUSES;
