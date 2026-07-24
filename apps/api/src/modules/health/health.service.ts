import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RabbitMqPublisher } from '../../infrastructure/messaging/rabbitmq.publisher';
import { RedisService } from '../../infrastructure/redis/redis.service';

export type ProbeStatus = 'ok' | 'degraded' | 'error';

export interface LivenessResponse {
  status: 'ok';
  service: string;
  timestamp: string;
}

export interface ReadinessResponse {
  status: ProbeStatus;
  service: string;
  timestamp: string;
  checks: {
    database: { status: ProbeStatus; latencyMs?: number; message?: string };
    redis: { status: ProbeStatus; message?: string };
    rabbitmq: { status: ProbeStatus; message?: string };
  };
}

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly rabbit: RabbitMqPublisher,
  ) {}

  getLiveness(): LivenessResponse {
    return {
      status: 'ok',
      service: 'flow-commerce-api',
      timestamp: new Date().toISOString(),
    };
  }

  async getReadiness(): Promise<ReadinessResponse> {
    const [database, redis, rabbitmq] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
      this.checkRabbit(),
    ]);

    const checks = { database, redis, rabbitmq };
    const criticalFailed = database.status === 'error';

    return {
      status: criticalFailed ? 'error' : 'ok',
      service: 'flow-commerce-api',
      timestamp: new Date().toISOString(),
      checks,
    };
  }

  private async checkDatabase(): Promise<{
    status: ProbeStatus;
    latencyMs?: number;
    message?: string;
  }> {
    const started = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', latencyMs: Date.now() - started };
    } catch (error) {
      return {
        status: 'error',
        latencyMs: Date.now() - started,
        message:
          error instanceof Error ? error.message : 'database_unreachable',
      };
    }
  }

  private async checkRedis(): Promise<{
    status: ProbeStatus;
    message?: string;
  }> {
    if (!this.redis.enabled) {
      return { status: 'ok', message: 'not_configured' };
    }
    const ok = await this.redis.ping();
    return ok
      ? { status: 'ok' }
      : { status: 'degraded', message: 'unreachable' };
  }

  private async checkRabbit(): Promise<{
    status: ProbeStatus;
    message?: string;
  }> {
    if (!this.rabbit.enabled) {
      return { status: 'ok', message: 'not_configured' };
    }
    const ok = await this.rabbit.ping();
    return ok
      ? { status: 'ok' }
      : { status: 'degraded', message: 'unreachable' };
  }
}
