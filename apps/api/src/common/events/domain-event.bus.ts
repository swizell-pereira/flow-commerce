import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'node:crypto';
import { RabbitMqPublisher } from '../../infrastructure/messaging/rabbitmq.publisher';
import { getCorrelationId } from '../context/request-context';
import {
  DOMAIN_EVENTS,
  DomainEventEnvelope,
  DomainEventName,
} from './domain-events';

/**
 * In-process domain bus (Nest EventEmitter) with optional RabbitMQ fan-out.
 * Same contracts will be used when services are extracted.
 */
@Injectable()
export class DomainEventBus {
  private readonly logger = new Logger(DomainEventBus.name);

  constructor(
    private readonly emitter: EventEmitter2,
    private readonly rabbit: RabbitMqPublisher,
  ) {}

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
      correlationId: getCorrelationId(),
      data,
    };

    await this.emitter.emitAsync(type, envelope);

    try {
      await this.rabbit.publish(envelope);
    } catch (error) {
      this.logger.warn(
        `RabbitMQ publish skipped/failed type=${type} eventId=${envelope.eventId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    return envelope;
  }
}

export { DOMAIN_EVENTS };
