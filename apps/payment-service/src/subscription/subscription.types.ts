export enum SubscriptionStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  FROZEN = 'FROZEN',
  CANCELLED = 'CANCELLED',
}

export interface SubscriptionCustomerSnapshot {
  firstName: string;
  lastName: string;
  email: string;
}

export interface SubscriptionSnapshot {
  id: string;
  customerId: string;
  status: SubscriptionStatus;
  amountPaid: string | number;
  planPrice: string | number;
  taxPercentage: number;
  currency: string;
  customer: SubscriptionCustomerSnapshot;
}
