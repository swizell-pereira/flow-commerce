import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RabbitMqConsumer } from '../messaging/rabbitmq.consumer';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rabbit: RabbitMqConsumer,
  ) {}

  getLiveness() {
    return {
      status: 'ok' as const,
      service: 'notification-service',
      timestamp: new Date().toISOString(),
    };
  }

  async getReadiness() {
    const database = await this.checkDatabase();
    const rabbitmq = await this.checkRabbit();
    const status =
      database.status === 'error' || rabbitmq.status === 'error'
        ? 'error'
        : 'ok';
    return {
      status,
      service: 'notification-service',
      timestamp: new Date().toISOString(),
      checks: { database, rabbitmq },
    };
  }

  private async checkDatabase() {
    const started = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok' as const, latencyMs: Date.now() - started };
    } catch (error) {
      return {
        status: 'error' as const,
        latencyMs: Date.now() - started,
        message: error instanceof Error ? error.message : 'db_error',
      };
    }
  }

  private async checkRabbit() {
    const ok = await this.rabbit.ping();
    return ok
      ? { status: 'ok' as const }
      : { status: 'error' as const, message: 'unreachable' };
  }
}
