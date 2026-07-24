import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import amqp from 'amqplib';
import { DomainEventEnvelope } from '../../common/events/domain-events';

const EXCHANGE = 'flowcommerce.events';

type AmqpConnection = Awaited<ReturnType<typeof amqp.connect>>;
type AmqpChannel = Awaited<ReturnType<AmqpConnection['createChannel']>>;

@Injectable()
export class RabbitMqPublisher implements OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqPublisher.name);
  private connection: AmqpConnection | null = null;
  private channel: AmqpChannel | null = null;
  private connecting: Promise<void> | null = null;

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return Boolean(this.config.get<string>('RABBITMQ_URL'));
  }

  async ping(): Promise<boolean> {
    if (!this.enabled) return false;
    try {
      await this.ensureChannel();
      return true;
    } catch {
      return false;
    }
  }

  async publish(envelope: DomainEventEnvelope): Promise<void> {
    if (!this.enabled) return;
    const channel = await this.ensureChannel();
    const routingKey = envelope.type;
    const body = Buffer.from(JSON.stringify(envelope));
    channel.publish(EXCHANGE, routingKey, body, {
      contentType: 'application/json',
      messageId: envelope.eventId,
      headers: {
        tenantId: envelope.tenantId,
        correlationId: envelope.correlationId ?? '',
        type: envelope.type,
      },
      persistent: true,
    });
  }

  private async ensureChannel(): Promise<AmqpChannel> {
    if (this.channel) return this.channel;
    if (!this.connecting) {
      this.connecting = this.connect();
    }
    await this.connecting;
    this.connecting = null;
    if (!this.channel) {
      throw new Error('RabbitMQ channel unavailable');
    }
    return this.channel;
  }

  private async connect(): Promise<void> {
    const url = this.config.get<string>('RABBITMQ_URL');
    if (!url) return;
    this.connection = await amqp.connect(url);
    this.channel = await this.connection.createChannel();
    await this.channel.assertExchange(EXCHANGE, 'topic', { durable: true });
    this.logger.log(`Connected to RabbitMQ exchange=${EXCHANGE}`);
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch {
      // ignore shutdown errors
    }
  }
}
