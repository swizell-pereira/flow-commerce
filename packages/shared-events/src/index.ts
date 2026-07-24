export const DOMAIN_EVENTS = {
  PAYMENT_SUCCEEDED: 'payment.succeeded',
  PAYMENT_REFUNDED: 'payment.refunded',
  INVOICE_GENERATED: 'invoice.generated',
  SUBSCRIPTION_ACTIVATED: 'subscription.activated',
  SUBSCRIPTION_STATUS_CHANGED: 'subscription.status_changed',
  CUSTOMER_CREATED: 'customer.created',
  CUSTOMER_STATUS_CHANGED: 'customer.status_changed',
  ATTENDANCE_CHECKED_IN: 'attendance.checked_in',
  ATTENDANCE_CHECKED_OUT: 'attendance.checked_out',
  ATTENDANCE_DENIED: 'attendance.denied',
  MEMBERSHIP_PLAN_UPSERTED: 'membership_plan.upserted',
  TENANT_UPDATED: 'tenant.updated',
  NOTIFICATION_REQUESTED: 'notification.requested',
} as const;

export type DomainEventName =
  (typeof DOMAIN_EVENTS)[keyof typeof DOMAIN_EVENTS];

export interface DomainEventEnvelope<T = Record<string, unknown>> {
  eventId: string;
  type: DomainEventName;
  tenantId: string;
  occurredAt: string;
  correlationId?: string;
  data: T;
}

export interface PaymentSucceededPayload {
  paymentId: string;
  subscriptionId: string;
  customerId: string;
  purpose: string;
  totalAmount: string;
  currency: string;
  paymentMethod: string;
  paidAt: string;
  actorUserId: string;
}

export interface PaymentRefundedPayload {
  paymentId: string;
  parentPaymentId: string;
  subscriptionId: string;
  customerId: string;
  totalAmount: string;
  currency: string;
  paymentMethod: string;
  paidAt: string;
  actorUserId: string;
}

export interface InvoiceGeneratedPayload {
  invoiceId: string;
  invoiceNumber: string;
  paymentId: string;
  subscriptionId: string;
  customerId: string;
  totalAmount: string;
  currency: string;
}

export const FLOWCOMMERCE_EVENTS_EXCHANGE = 'flowcommerce.events';
