import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { RabbitMqConsumer } from '../messaging/rabbitmq.consumer';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rabbit: RabbitMqConsumer,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  getLiveness() {
    return {
      status: 'ok' as const,
      service: 'dashboard-service',
      timestamp: new Date().toISOString(),
    };
  }

  async getReadiness() {
    const database = await this.checkDatabase();
    const rabbitmq = await this.checkRabbit();
    const redisUrl = this.config.get<string>('REDIS_URL');
    const redis = redisUrl
      ? await this.checkRedis()
      : { status: 'skipped' as const };

    const status =
      database.status === 'error' || rabbitmq.status === 'error'
        ? 'error'
        : redisUrl && redis.status === 'error'
          ? 'error'
          : 'ok';

    return {
      status,
      service: 'dashboard-service',
      timestamp: new Date().toISOString(),
      checks: { database, rabbitmq, redis },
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

  private async checkRedis() {
    const ok = await this.redis.ping();
    return ok
      ? { status: 'ok' as const }
      : { status: 'error' as const, message: 'unreachable' };
  }
}
