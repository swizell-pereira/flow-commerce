import { Injectable, Logger } from '@nestjs/common';
import { NotificationService } from '../notifications/notification.service';
import {
  DOMAIN_EVENTS,
  DomainEventEnvelope,
} from './domain-events';

@Injectable()
export class DomainEventHandler {
  private readonly logger = new Logger(DomainEventHandler.name);

  constructor(private readonly notifications: NotificationService) {}

  async handle(envelope: DomainEventEnvelope): Promise<void> {
    switch (envelope.type) {
      case DOMAIN_EVENTS.PAYMENT_SUCCEEDED:
        await this.notifications.enqueueFromEvent(envelope, {
          templateKey: 'payment_succeeded',
          subject: 'Payment received',
          bodyPreview: `Payment ${String(envelope.data.paymentId ?? '')} recorded for ${String(envelope.data.totalAmount ?? '')} ${String(envelope.data.currency ?? '')}`,
          recipientHint: String(envelope.data.customerId ?? ''),
        });
        break;
      case DOMAIN_EVENTS.PAYMENT_REFUNDED:
        await this.notifications.enqueueFromEvent(envelope, {
          templateKey: 'payment_refunded',
          subject: 'Refund processed',
          bodyPreview: `Refund ${String(envelope.data.paymentId ?? '')} for ${String(envelope.data.totalAmount ?? '')}`,
          recipientHint: String(envelope.data.customerId ?? ''),
        });
        break;
      case DOMAIN_EVENTS.INVOICE_GENERATED:
        await this.notifications.enqueueFromEvent(envelope, {
          templateKey: 'invoice_generated',
          subject: `Invoice ${String(envelope.data.invoiceNumber ?? '')}`,
          bodyPreview: `Invoice ${String(envelope.data.invoiceNumber ?? '')} total ${String(envelope.data.totalAmount ?? '')}`,
          recipientHint: String(envelope.data.customerId ?? ''),
        });
        break;
      case DOMAIN_EVENTS.SUBSCRIPTION_ACTIVATED:
        await this.notifications.enqueueFromEvent(envelope, {
          templateKey: 'subscription_activated',
          subject: 'Membership activated',
          bodyPreview: `Subscription ${String(envelope.data.subscriptionId ?? '')} is now active`,
          recipientHint: String(envelope.data.customerId ?? ''),
        });
        break;
      default:
        this.logger.debug(`Ignoring event type=${envelope.type}`);
    }
  }
}
