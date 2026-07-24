import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RabbitMqConsumerBase } from '@flowcommerce/shared-utils';
import {
  DOMAIN_EVENTS,
  type DomainEventEnvelope,
  type PaymentSucceededPayload,
} from '../../messaging/domain-events';
import { PaymentSucceededListener } from './payment-succeeded.listener';

const QUEUE = 'subscription-service.payment-succeeded';

/**
 * Consumes payment.succeeded from payment-service (RabbitMQ) and activates /
 * renews the matching subscription. Disabled in the test environment.
 */
@Injectable()
export class PaymentSucceededRabbitConsumer extends RabbitMqConsumerBase {
  constructor(
    config: ConfigService,
    private readonly listener: PaymentSucceededListener,
  ) {
    super(config, {
      queue: QUEUE,
      routingKeys: [DOMAIN_EVENTS.PAYMENT_SUCCEEDED],
    });
  }

  protected async handleEnvelope(
    envelope: DomainEventEnvelope,
  ): Promise<void> {
    if (envelope.type !== DOMAIN_EVENTS.PAYMENT_SUCCEEDED) {
      throw new Error('Invalid payment.succeeded envelope');
    }
    await this.listener.handle(
      envelope as unknown as DomainEventEnvelope<PaymentSucceededPayload>,
    );
  }
}
