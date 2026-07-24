import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { DomainEventEnvelope } from './domain-events';
import { DashboardProjector } from '../dashboard/projectors/dashboard.projector';

@Injectable()
export class DomainEventHandler {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projector: DashboardProjector,
    private readonly redis: RedisService,
  ) {}

  async handle(envelope: DomainEventEnvelope): Promise<void> {
    const existing = await this.prisma.processedEvent.findUnique({
      where: { eventId: envelope.eventId },
    });
    if (existing) return;

    await this.projector.apply(envelope);

    await this.prisma.processedEvent.create({
      data: {
        eventId: envelope.eventId,
        eventType: String(envelope.type),
        tenantId: envelope.tenantId,
      },
    });

    await this.redis.del(`dashboard:overview:${envelope.tenantId}`);
    await this.redis.del(`dashboard:timezone:${envelope.tenantId}`);
  }
}
