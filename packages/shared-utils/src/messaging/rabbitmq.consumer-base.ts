import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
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

export interface RabbitMqConsumerOptions {
  queue: string;
  routingKeys: string[];
  prefetch?: number;
  /** When false, missing RABBITMQ_URL skips consumer (optional messaging). Default true. */
  required?: boolean;
}

/**
 * Base resilient consumer. Subclass and implement handleEnvelope.
 */
@Injectable()
export abstract class RabbitMqConsumerBase
  implements OnModuleInit, OnModuleDestroy
{
  protected readonly logger = new Logger(this.constructor.name);
  private connection: AmqpConnection | null = null;
  private channel: AmqpChannel | null = null;
  private destroyed = false;
  private reconnectAttempt = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private starting: Promise<void> | null = null;

  constructor(
    protected readonly config: ConfigService,
    private readonly options: RabbitMqConsumerOptions,
  ) {}

  protected abstract handleEnvelope(
    envelope: DomainEventEnvelope,
  ): Promise<void>;

  async onModuleInit(): Promise<void> {
    if (this.config.get<string>('NODE_ENV') === 'test') {
      this.logger.warn('Skipping RabbitMQ consumer in test environment');
      return;
    }
    if (!this.config.get<string>('RABBITMQ_URL')) {
      if (this.options.required !== false) {
        this.logger.warn('RABBITMQ_URL not set — consumer disabled');
      }
      return;
    }
    try {
      await this.start();
    } catch (error) {
      this.logger.error(
        `RabbitMQ consumer failed to start: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      this.scheduleReconnect();
    }
  }

  async ping(): Promise<boolean> {
    if (!this.config.get<string>('RABBITMQ_URL')) {
      return this.options.required === false;
    }
    try {
      if (!this.channel) await this.start();
      return Boolean(this.channel);
    } catch {
      return false;
    }
  }

  private async start(): Promise<void> {
    if (this.starting) {
      await this.starting;
      return;
    }
    this.starting = this.connectAndConsume();
    try {
      await this.starting;
    } finally {
      this.starting = null;
    }
  }

  private async connectAndConsume(): Promise<void> {
    if (this.destroyed) return;
    const url = this.config.getOrThrow<string>('RABBITMQ_URL');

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
      this.channel = null;
    });

    await channel.assertExchange(FLOWCOMMERCE_EVENTS_EXCHANGE, 'topic', {
      durable: true,
    });
    await channel.assertQueue(this.options.queue, { durable: true });
    for (const key of this.options.routingKeys) {
      await channel.bindQueue(
        this.options.queue,
        FLOWCOMMERCE_EVENTS_EXCHANGE,
        key,
      );
    }
    await channel.prefetch(this.options.prefetch ?? 10);

    await channel.consume(this.options.queue, (msg) => {
      if (!msg || !this.channel) return;
      void this.processMessage(msg);
    });

    this.connection = connection;
    this.channel = channel;
    this.reconnectAttempt = 0;
    this.logger.log(
      `Consuming queue=${this.options.queue} exchange=${FLOWCOMMERCE_EVENTS_EXCHANGE} keys=${this.options.routingKeys.join(',')}`,
    );
  }

  private async processMessage(msg: amqp.ConsumeMessage): Promise<void> {
    try {
      const envelope = JSON.parse(
        msg.content.toString(),
      ) as DomainEventEnvelope;
      if (!envelope.tenantId || !envelope.eventId || !envelope.type) {
        throw new Error('Invalid event envelope');
      }
      await this.handleEnvelope(envelope);
      this.channel?.ack(msg);
    } catch (error) {
      this.logger.error(
        `Failed to process message: ${error instanceof Error ? error.message : String(error)}`,
      );
      this.channel?.nack(msg, false, false);
    }
  }

  private resetConnection(): void {
    this.channel = null;
    this.connection = null;
    this.starting = null;
  }

  private scheduleReconnect(): void {
    if (this.destroyed || this.reconnectTimer) return;
    if (!this.config.get<string>('RABBITMQ_URL')) return;
    const delay = Math.min(
      BASE_RECONNECT_MS * 2 ** this.reconnectAttempt,
      MAX_RECONNECT_MS,
    );
    this.reconnectAttempt += 1;
    this.logger.log(`Scheduling RabbitMQ consumer reconnect in ${delay}ms`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.start().catch((err) => {
        this.logger.error(
          `RabbitMQ consumer reconnect failed: ${err instanceof Error ? err.message : String(err)}`,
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
