export enum AccessDenialReason {
  NO_ACTIVE_SUBSCRIPTION = 'NO_ACTIVE_SUBSCRIPTION',
  SUBSCRIPTION_EXPIRED = 'SUBSCRIPTION_EXPIRED',
  SUBSCRIPTION_FROZEN = 'SUBSCRIPTION_FROZEN',
  SUBSCRIPTION_CANCELLED = 'SUBSCRIPTION_CANCELLED',
  CUSTOMER_INACTIVE = 'CUSTOMER_INACTIVE',
  PLAN_INACTIVE = 'PLAN_INACTIVE',
  ALREADY_CHECKED_IN = 'ALREADY_CHECKED_IN',
  VISIT_LIMIT_REACHED = 'VISIT_LIMIT_REACHED',
  PLAN_CAPACITY_REACHED = 'PLAN_CAPACITY_REACHED',
  NOT_CHECKED_IN = 'NOT_CHECKED_IN',
  ALREADY_CHECKED_OUT = 'ALREADY_CHECKED_OUT',
}

export interface EligibilityCustomer {
  id: string;
  status: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface EligibilityPlan {
  id: string;
  status: string;
  maxVisitsPerDay: number | null;
  maxActiveMembers: number | null;
  deletedAt: string | null;
}

export interface EligibilitySubscription {
  id: string;
  endDate: string;
  membershipPlanId: string;
  membershipPlan: EligibilityPlan;
}

export type SubscriptionEligibilityResult =
  | {
      allowed: true;
      customer: EligibilityCustomer;
      subscription: EligibilitySubscription;
    }
  | {
      allowed: false;
      reason: AccessDenialReason;
      customer: EligibilityCustomer;
      subscriptionId: string | null;
      subscription?: EligibilitySubscription | null;
    };
