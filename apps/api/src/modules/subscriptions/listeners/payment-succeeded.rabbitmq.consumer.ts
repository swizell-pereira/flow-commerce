import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import amqp from 'amqplib';
import {
  DOMAIN_EVENTS,
  type DomainEventEnvelope,
  type PaymentSucceededPayload,
} from '../../../common/events/domain-events';
import { PaymentSucceededListener } from './payment-succeeded.listener';

const EXCHANGE = 'flowcommerce.events';
const QUEUE = 'api.payment-succeeded.subscriptions';

type AmqpConnection = Awaited<ReturnType<typeof amqp.connect>>;
type AmqpChannel = Awaited<ReturnType<AmqpConnection['createChannel']>>;

/**
 * Bridges payment-service RabbitMQ events into Subscription activation.
 * Enabled only when PAYMENT_SERVICE_URL is set (strangler mode) to avoid
 * double-handling with the in-process DomainEventBus path.
 */
@Injectable()
export class PaymentSucceededRabbitConsumer
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PaymentSucceededRabbitConsumer.name);
  private connection: AmqpConnection | null = null;
  private channel: AmqpChannel | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly listener: PaymentSucceededListener,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.config.get<string>('NODE_ENV') === 'test') {
      this.logger.warn('Skipping payment.succeeded RabbitMQ consumer in test');
      return;
    }
    if (!this.config.get<string>('PAYMENT_SERVICE_URL')) {
      this.logger.log(
        'Local payments mode — payment.succeeded handled in-process only',
      );
      return;
    }
    if (this.config.get<string>('SUBSCRIPTION_SERVICE_URL')) {
      this.logger.log(
        'Subscription-service owns activation — it consumes payment.succeeded, not the monolith',
      );
      return;
    }
    if (!this.config.get<string>('RABBITMQ_URL')) {
      this.logger.warn(
        'PAYMENT_SERVICE_URL set but RABBITMQ_URL missing — subscription activation from payments will not run',
      );
      return;
    }
    await this.start();
  }

  private async start(): Promise<void> {
    const url = this.config.getOrThrow<string>('RABBITMQ_URL');
    this.connection = await amqp.connect(url);
    this.channel = await this.connection.createChannel();
    await this.channel.assertExchange(EXCHANGE, 'topic', { durable: true });
    await this.channel.assertQueue(QUEUE, { durable: true });
    await this.channel.bindQueue(
      QUEUE,
      EXCHANGE,
      DOMAIN_EVENTS.PAYMENT_SUCCEEDED,
    );
    await this.channel.prefetch(10);

    await this.channel.consume(QUEUE, (msg) => {
      if (!msg || !this.channel) return;
      void this.processMessage(msg);
    });

    this.logger.log(
      `Consuming queue=${QUEUE} routingKey=${DOMAIN_EVENTS.PAYMENT_SUCCEEDED}`,
    );
  }

  private async processMessage(msg: amqp.ConsumeMessage): Promise<void> {
    try {
      const envelope = JSON.parse(
        msg.content.toString(),
      ) as DomainEventEnvelope<PaymentSucceededPayload>;
      if (
        !envelope.tenantId ||
        !envelope.eventId ||
        envelope.type !== DOMAIN_EVENTS.PAYMENT_SUCCEEDED
      ) {
        throw new Error('Invalid payment.succeeded envelope');
      }
      await this.listener.handle(envelope);
      this.channel?.ack(msg);
    } catch (error) {
      this.logger.error(
        `Failed payment.succeeded: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      this.channel?.nack(msg, false, false);
    }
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
