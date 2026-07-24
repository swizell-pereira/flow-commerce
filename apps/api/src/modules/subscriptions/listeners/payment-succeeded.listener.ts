import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import {
  PaymentPurpose,
  SubscriptionLifecycleEventType,
  SubscriptionStatus,
} from '@prisma/client';
import { DomainEventBus } from '../../../common/events/domain-event.bus';
import {
  DOMAIN_EVENTS,
  type DomainEventEnvelope,
  type PaymentSucceededPayload,
} from '../../../common/events/domain-events';
import {
  addDuration,
  startOfUtcDay,
} from '../../../common/utils/date.util';
import { PrismaService } from '../../../database/prisma.service';

/**
 * Consumes PaymentSucceeded (in-process locally; RabbitMQ when payment-service owns money).
 * Owns subscription activation / renewal side effects formerly inside Payments.
 *
 * When SUBSCRIPTION_SERVICE_URL is set, subscription-service owns activation
 * via its own RabbitMQ consumer — this handler becomes a no-op to avoid
 * double-processing.
 */
@Injectable()
export class PaymentSucceededListener {
  private readonly logger = new Logger(PaymentSucceededListener.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: DomainEventBus,
    private readonly config: ConfigService,
  ) {}

  @OnEvent(DOMAIN_EVENTS.PAYMENT_SUCCEEDED)
  async handle(
    envelope: DomainEventEnvelope<PaymentSucceededPayload>,
  ): Promise<void> {
    if (this.config.get<string>('SUBSCRIPTION_SERVICE_URL')) {
      this.logger.log(
        'Subscription-service owns activation — skipping in-process PaymentSucceeded handling',
      );
      return;
    }

    const { tenantId, data } = envelope;

    const alreadyApplied = await this.prisma.subscriptionLifecycleEvent.findFirst(
      {
        where: {
          tenantId,
          subscriptionId: data.subscriptionId,
          metadata: {
            path: ['paymentId'],
            equals: data.paymentId,
          },
        },
        select: { id: true },
      },
    );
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

      await this.events.publish(DOMAIN_EVENTS.SUBSCRIPTION_ACTIVATED, tenantId, {
        subscriptionId: subscription.id,
        customerId: data.customerId,
        paymentId: data.paymentId,
        status: SubscriptionStatus.ACTIVE,
        membershipPlanId: subscription.membershipPlanId,
        planName: subscription.membershipPlan?.name ?? '',
        endDate: subscription.endDate.toISOString(),
        purpose: data.purpose,
      });
      return;
    }

    if (
      data.purpose === PaymentPurpose.RENEWAL &&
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

      await this.events.publish(DOMAIN_EVENTS.SUBSCRIPTION_ACTIVATED, tenantId, {
        subscriptionId: subscription.id,
        customerId: data.customerId,
        paymentId: data.paymentId,
        status: SubscriptionStatus.ACTIVE,
        membershipPlanId: subscription.membershipPlanId,
        planName: subscription.membershipPlan?.name ?? '',
        endDate: newEndDate.toISOString(),
        purpose: PaymentPurpose.RENEWAL,
      });
    }
  }
}
