import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { DomainEventEnvelope } from '@flowcommerce/shared-events';
import { RabbitMqConsumerBase } from '@flowcommerce/shared-utils';
import { DomainEventHandler } from './domain-event.handler';
import { DOMAIN_EVENTS } from './domain-events';

const QUEUE = 'notification-service.events';

const ROUTING_KEYS = [
  DOMAIN_EVENTS.PAYMENT_SUCCEEDED,
  DOMAIN_EVENTS.PAYMENT_REFUNDED,
  DOMAIN_EVENTS.INVOICE_GENERATED,
  DOMAIN_EVENTS.SUBSCRIPTION_ACTIVATED,
];

@Injectable()
export class RabbitMqConsumer extends RabbitMqConsumerBase {
  constructor(
    config: ConfigService,
    private readonly handler: DomainEventHandler,
  ) {
    super(config, { queue: QUEUE, routingKeys: ROUTING_KEYS });
  }

  protected async handleEnvelope(
    envelope: DomainEventEnvelope,
  ): Promise<void> {
    await this.handler.handle(envelope);
  }
}
