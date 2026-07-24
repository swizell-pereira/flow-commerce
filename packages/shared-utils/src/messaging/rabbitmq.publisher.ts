import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DomainEventEnvelope,
  FLOWCOMMERCE_EVENTS_EXCHANGE,
} from '@flowcommerce/shared-events';
import amqp from 'amqplib';

type AmqpConnection = Awaited<ReturnType<typeof amqp.connect>>;
type AmqpChannel = Awaited<ReturnType<AmqpConnection['createChannel']>>;

const BASE_RECONNECT_MS = 1000;
const MAX_RECONNECT_MS = 30000;

/**
 * Resilient RabbitMQ publisher with automatic reconnect on connection loss.
 */
@Injectable()
export class RabbitMqPublisher implements OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqPublisher.name);
  private connection: AmqpConnection | null = null;
  private channel: AmqpChannel | null = null;
  private connecting: Promise<void> | null = null;
  private destroyed = false;
  private reconnectAttempt = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return Boolean(this.config.get<string>('RABBITMQ_URL'));
  }

  async ping(): Promise<boolean> {
    if (!this.enabled) return true;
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
    channel.publish(
      FLOWCOMMERCE_EVENTS_EXCHANGE,
      envelope.type,
      Buffer.from(JSON.stringify(envelope)),
      {
        contentType: 'application/json',
        messageId: envelope.eventId,
        headers: {
          tenantId: envelope.tenantId,
          correlationId: envelope.correlationId ?? '',
          type: envelope.type,
        },
        persistent: true,
      },
    );
  }

  private async ensureChannel(): Promise<AmqpChannel> {
    if (this.channel) return this.channel;
    if (!this.connecting) this.connecting = this.connect();
    try {
      await this.connecting;
    } finally {
      this.connecting = null;
    }
    if (!this.channel) throw new Error('RabbitMQ channel unavailable');
    return this.channel;
  }

  private async connect(): Promise<void> {
    const url = this.config.get<string>('RABBITMQ_URL');
    if (!url || this.destroyed) return;

    const connection = await amqp.connect(url);
    connection.on('error', (err) => {
      this.logger.error(
        `RabbitMQ connection error: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
    connection.on('close', () => {
      this.logger.warn('RabbitMQ connection closed');
      this.resetConnection();
      this.scheduleReconnect();
    });

    const channel = await connection.createChannel();
    channel.on('error', (err) => {
      this.logger.error(
        `RabbitMQ channel error: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
    channel.on('close', () => {
      this.logger.warn('RabbitMQ channel closed');
      this.channel = null;
    });

    await channel.assertExchange(FLOWCOMMERCE_EVENTS_EXCHANGE, 'topic', {
      durable: true,
    });

    this.connection = connection;
    this.channel = channel;
    this.reconnectAttempt = 0;
    this.logger.log(
      `Connected to RabbitMQ exchange=${FLOWCOMMERCE_EVENTS_EXCHANGE}`,
    );
  }

  private resetConnection(): void {
    this.channel = null;
    this.connection = null;
    this.connecting = null;
  }

  private scheduleReconnect(): void {
    if (this.destroyed || !this.enabled || this.reconnectTimer) return;
    const delay = Math.min(
      BASE_RECONNECT_MS * 2 ** this.reconnectAttempt,
      MAX_RECONNECT_MS,
    );
    this.reconnectAttempt += 1;
    this.logger.log(`Scheduling RabbitMQ reconnect in ${delay}ms`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.ensureChannel().catch((err) => {
        this.logger.error(
          `RabbitMQ reconnect failed: ${err instanceof Error ? err.message : String(err)}`,
        );
        this.scheduleReconnect();
      });
    }, delay);
  }

  async onModuleDestroy(): Promise<void> {
    this.destroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch {
      // ignore
    }
    this.resetConnection();
  }
}
