import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { RabbitMqPublisher } from '@flowcommerce/shared-utils';
import {
  DOMAIN_EVENTS,
  type DomainEventEnvelope,
  type DomainEventName,
} from './domain-events';

@Injectable()
export class DomainEventBus {
  private readonly logger = new Logger(DomainEventBus.name);

  constructor(private readonly rabbit: RabbitMqPublisher) {}

  async publish<T extends Record<string, unknown>>(
    type: DomainEventName,
    tenantId: string,
    data: T,
  ): Promise<DomainEventEnvelope<T>> {
    const envelope: DomainEventEnvelope<T> = {
      eventId: randomUUID(),
      type,
      tenantId,
      occurredAt: new Date().toISOString(),
      data,
    };

    try {
      await this.rabbit.publish(envelope);
    } catch (error) {
      this.logger.warn(
        `RabbitMQ publish failed type=${type} eventId=${envelope.eventId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    return envelope;
  }
}

export { DOMAIN_EVENTS };
