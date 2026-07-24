/** Re-exported from @flowcommerce/shared-events so domain imports still work. */
export {
  DOMAIN_EVENTS,
  FLOWCOMMERCE_EVENTS_EXCHANGE,
} from '@flowcommerce/shared-events';
export type {
  DomainEventEnvelope,
  DomainEventName,
} from '@flowcommerce/shared-events';

/** Payload published on customer creation (customer-service specific — not yet in shared-events). */
export interface CustomerCreatedPayload {
  customerId: string;
  status: string;
  createdAt: string;
}

/** Payload published when a customer's status transitions (e.g. ACTIVE -> INACTIVE). */
export interface CustomerStatusChangedPayload {
  customerId: string;
  previousStatus: string;
  status: string;
}
