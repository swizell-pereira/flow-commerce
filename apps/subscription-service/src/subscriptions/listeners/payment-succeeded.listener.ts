import { Injectable, Logger } from '@nestjs/common';
import {
  SubscriptionLifecycleEventType,
  SubscriptionStatus,
} from '@prisma/client';
import { addDuration, startOfUtcDay } from '../../common/utils/date.util';
import { PrismaService } from '../../database/prisma.service';
import { DomainEventBus } from '../../messaging/domain-event.bus';
import {
  DOMAIN_EVENTS,
  type DomainEventEnvelope,
  type PaymentSucceededPayload,
} from '../../messaging/domain-events';

/**
 * Consumes payment.succeeded (via RabbitMQ from payment-service) to activate
 * or renew the associated subscription. Idempotent by checking whether a
 * SubscriptionLifecycleEvent already recorded this paymentId.
 */
@Injectable()
export class PaymentSucceededListener {
  private readonly logger = new Logger(PaymentSucceededListener.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: DomainEventBus,
  ) {}

  async handle(
    envelope: DomainEventEnvelope<PaymentSucceededPayload>,
  ): Promise<void> {
    const { tenantId, data } = envelope;

    const alreadyApplied =
      await this.prisma.subscriptionLifecycleEvent.findFirst({
        where: {
          tenantId,
          subscriptionId: data.subscriptionId,
          metadata: {
            path: ['paymentId'],
            equals: data.paymentId,
          },
        },
        select: { id: true },
      });
    if (alreadyApplied) {
      this.logger.debug(
        `PaymentSucceeded already applied paymentId=${data.paymentId}`,
      );
      return;
    }

    const subscription = await this.prisma.subscription.findFirst({
      where: { id: data.subscriptionId, tenantId },
      include: { membershipPlan: true },
    });

    if (!subscription) {
      this.logger.error(
        `PaymentSucceeded missing subscription paymentId=${data.paymentId} subscriptionId=${data.subscriptionId}`,
      );
      return;
    }

    if (subscription.status === SubscriptionStatus.PENDING) {
      await this.prisma.$transaction(async (tx) => {
        await tx.subscription.update({
          where: { id: subscription.id },
          data: {
            status: SubscriptionStatus.ACTIVE,
            updatedBy: data.actorUserId,
          },
        });
        await tx.subscriptionLifecycleEvent.create({
          data: {
            tenantId,
            subscriptionId: subscription.id,
            eventType: SubscriptionLifecycleEventType.ACTIVATED,
            fromStatus: SubscriptionStatus.PENDING,
            toStatus: SubscriptionStatus.ACTIVE,
            metadata: { source: 'payment', paymentId: data.paymentId },
            createdBy: data.actorUserId,
          },
        });
      });

      await this.events.publish(
        DOMAIN_EVENTS.SUBSCRIPTION_ACTIVATED,
        tenantId,
        {
          subscriptionId: subscription.id,
          customerId: data.customerId,
          paymentId: data.paymentId,
          status: SubscriptionStatus.ACTIVE,
          membershipPlanId: subscription.membershipPlanId,
          planName: subscription.membershipPlan?.name ?? '',
          endDate: subscription.endDate.toISOString(),
          purpose: data.purpose,
        },
      );
      return;
    }

    if (
      data.purpose === 'RENEWAL' &&
      (subscription.status === SubscriptionStatus.ACTIVE ||
        subscription.status === SubscriptionStatus.EXPIRED)
    ) {
      const today = startOfUtcDay(new Date());
      const renewFrom =
        subscription.status === SubscriptionStatus.ACTIVE &&
        subscription.endDate > today
          ? startOfUtcDay(subscription.endDate)
          : today;
      const newEndDate = addDuration(
        renewFrom,
        subscription.membershipPlan.duration,
        subscription.membershipPlan.durationUnit,
      );

      await this.prisma.$transaction(async (tx) => {
        await tx.subscription.update({
          where: { id: subscription.id },
          data: {
            status: SubscriptionStatus.ACTIVE,
            endDate: newEndDate,
            nextBillingDate: subscription.autoRenew ? newEndDate : null,
            updatedBy: data.actorUserId,
          },
        });
        await tx.subscriptionLifecycleEvent.create({
          data: {
            tenantId,
            subscriptionId: subscription.id,
            eventType: SubscriptionLifecycleEventType.RENEWED,
            fromStatus: subscription.status,
            toStatus: SubscriptionStatus.ACTIVE,
            metadata: {
              source: 'payment',
              paymentId: data.paymentId,
              renewFrom: renewFrom.toISOString(),
              newEndDate: newEndDate.toISOString(),
            },
            createdBy: data.actorUserId,
          },
        });
      });

      await this.events.publish(
        DOMAIN_EVENTS.SUBSCRIPTION_ACTIVATED,
        tenantId,
        {
          subscriptionId: subscription.id,
          customerId: data.customerId,
          paymentId: data.paymentId,
          status: SubscriptionStatus.ACTIVE,
          membershipPlanId: subscription.membershipPlanId,
          planName: subscription.membershipPlan?.name ?? '',
          endDate: newEndDate.toISOString(),
          purpose: 'RENEWAL',
        },
      );
    }
  }
}
