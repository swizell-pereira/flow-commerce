import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RabbitMqPublisher } from '@flowcommerce/shared-utils';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rabbit: RabbitMqPublisher,
    private readonly config: ConfigService,
  ) {}

  getLiveness() {
    return {
      status: 'ok' as const,
      service: 'subscription-service',
      timestamp: new Date().toISOString(),
    };
  }

  async getReadiness() {
    const database = await this.checkDatabase();
    const rabbitmq = this.config.get<string>('RABBITMQ_URL')
      ? await this.checkRabbit()
      : { status: 'skipped' as const };
    const status = database.status === 'error' ? 'error' : 'ok';
    return {
      status,
      service: 'subscription-service',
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
