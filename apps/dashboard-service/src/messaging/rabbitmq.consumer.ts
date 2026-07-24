import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { DomainEventEnvelope } from '@flowcommerce/shared-events';
import { RabbitMqConsumerBase } from '@flowcommerce/shared-utils';
import { DomainEventHandler } from './domain-event.handler';
import { DOMAIN_EVENTS } from './domain-events';

const QUEUE = 'dashboard-service.events';
const ROUTING_KEYS = Object.values(DOMAIN_EVENTS);

@Injectable()
export class RabbitMqConsumer extends RabbitMqConsumerBase {
  constructor(
    config: ConfigService,
    private readonly handler: DomainEventHandler,
  ) {
    super(config, { queue: QUEUE, routingKeys: ROUTING_KEYS, prefetch: 20 });
  }

  protected async handleEnvelope(
    envelope: DomainEventEnvelope,
  ): Promise<void> {
    await this.handler.handle(envelope);
  }
}
