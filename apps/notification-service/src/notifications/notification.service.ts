import { Injectable, Logger } from '@nestjs/common';
import {
  NotificationChannel,
  NotificationStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { DomainEventEnvelope } from '../messaging/domain-events';

export interface CreateNotificationInput {
  tenantId: string;
  templateKey: string;
  channel?: NotificationChannel;
  recipientHint?: string;
  subject: string;
  bodyPreview: string;
  sourceEventId?: string;
  sourceEventType?: string;
  payload?: Prisma.InputJsonValue;
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(private readonly prisma: PrismaService) {}

  async enqueueFromEvent(
    envelope: DomainEventEnvelope,
    input: Omit<CreateNotificationInput, 'tenantId' | 'sourceEventId' | 'sourceEventType'>,
  ) {
    return this.create({
      ...input,
      tenantId: envelope.tenantId,
      sourceEventId: envelope.eventId,
      sourceEventType: envelope.type,
      payload: envelope.data as Prisma.InputJsonValue,
    });
  }

  async create(input: CreateNotificationInput) {
    try {
      const notification = await this.prisma.notification.create({
        data: {
          tenantId: input.tenantId,
          channel: input.channel ?? NotificationChannel.EMAIL,
          status: NotificationStatus.PENDING,
          templateKey: input.templateKey,
          recipientHint: input.recipientHint,
          subject: input.subject,
          bodyPreview: input.bodyPreview,
          sourceEventId: input.sourceEventId,
          sourceEventType: input.sourceEventType,
          payload: input.payload ?? undefined,
        },
      });

      // Phase stub: mark SENT immediately (SMTP/provider in a later sprint)
      const sent = await this.prisma.notification.update({
        where: { id: notification.id },
        data: {
          status: NotificationStatus.SENT,
          sentAt: new Date(),
        },
      });

      this.logger.log(
        JSON.stringify({
          msg: 'notification_sent_stub',
          notificationId: sent.id,
          tenantId: sent.tenantId,
          templateKey: sent.templateKey,
          sourceEventType: sent.sourceEventType,
        }),
      );

      return sent;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        this.logger.warn(
          `Duplicate notification skipped tenantId=${input.tenantId} eventId=${input.sourceEventId} template=${input.templateKey}`,
        );
        return this.prisma.notification.findFirst({
          where: {
            tenantId: input.tenantId,
            sourceEventId: input.sourceEventId,
            templateKey: input.templateKey,
          },
        });
      }
      throw error;
    }
  }

  async listByTenant(tenantId: string, take = 50) {
    return this.prisma.notification.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(take, 100),
    });
  }
}
