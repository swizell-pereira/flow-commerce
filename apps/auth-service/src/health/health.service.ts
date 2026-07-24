import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  assertReadyOrThrow,
  createLiveness,
} from '@flowcommerce/shared-utils';
import { PrismaService } from '../database/prisma.service';
import { RabbitMqPublisher } from '@flowcommerce/shared-utils';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rabbit: RabbitMqPublisher,
    private readonly config: ConfigService,
  ) {}

  getLiveness() {
    return createLiveness('auth-service');
  }

  async getReadiness() {
    const database = await this.checkDatabase();
    const rabbitUrl = this.config.get<string>('RABBITMQ_URL');
    const rabbitmq = rabbitUrl
      ? await this.checkRabbit()
      : { status: 'skipped' as const };

    const status =
      database.status === 'error' || rabbitmq.status === 'error'
        ? 'error'
        : 'ok';

    return {
      status,
      service: 'auth-service',
      timestamp: new Date().toISOString(),
      checks: { database, rabbitmq },
    };
  }

  assertReady() {
    return this.getReadiness().then(assertReadyOrThrow);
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
