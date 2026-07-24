import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  MembershipPlan,
  Prisma,
  Subscription,
  SubscriptionLifecycleEventType,
  SubscriptionStatus,
} from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import {
  addDuration,
  addUtcDays,
  diffUtcDays,
  startOfUtcDay,
} from '../../common/utils/date.util';
import { DomainEventBus } from '../../messaging/domain-event.bus';
import { DOMAIN_EVENTS } from '../../messaging/domain-events';
import { PrismaService } from '../../database/prisma.service';
import { CancelSubscriptionDto } from '../dto/cancel-subscription.dto';
import { ChangePlanDto } from '../dto/change-plan.dto';
import { CreateSubscriptionDto } from '../dto/create-subscription.dto';
import { FreezeSubscriptionDto } from '../dto/freeze-subscription.dto';
import { SubscriptionResponseDto } from '../dto/subscription-response.dto';
import { toSubscriptionResponseDto } from '../mappers/subscription.mapper';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import { SubscriptionPricingService } from './subscription-pricing.service';
import { SubscriptionValidationService } from './subscription-validation.service';

@Injectable()
export class SubscriptionLifecycleService {
  private readonly logger = new Logger(SubscriptionLifecycleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly validation: SubscriptionValidationService,
    private readonly pricing: SubscriptionPricingService,
    private readonly events: DomainEventBus,
  ) {}

  async create(
    actor: AuthenticatedUser,
    dto: CreateSubscriptionDto,
  ): Promise<SubscriptionResponseDto> {
    const startDate = startOfUtcDay(
      dto.startDate ? new Date(dto.startDate) : new Date(),
    );

    // Customer validation is a network call to the monolith — resolve it
    // before opening a DB transaction.
    const customer = await this.validation.getEligibleCustomerSnapshot(
      actor.tenantId,
      dto.customerId,
    );

    const created = await this.prisma.$transaction(async (tx) => {
      await this.validation.assertNoBlockingSubscription(
        actor.tenantId,
        dto.customerId,
        tx,
      );
      const plan = await this.validation.getUsablePlanOrThrow(
        actor.tenantId,
        dto.membershipPlanId,
        tx,
      );
      await this.validation.assertPlanHasCapacity(
        actor.tenantId,
        plan,
        undefined,
        tx,
      );

      const endDate = addDuration(startDate, plan.duration, plan.durationUnit);
      const snapshot = this.pricing.snapshotFromPlan({
        plan,
        includeJoiningFee: true,
      });

      const initialStatus = dto.startPending
        ? SubscriptionStatus.PENDING
        : SubscriptionStatus.ACTIVE;

      const subscription = await tx.subscription.create({
        data: {
          tenantId: actor.tenantId,
          customerId: dto.customerId,
          membershipPlanId: plan.id,
          customerFirstName: customer.firstName,
          customerLastName: customer.lastName,
          customerEmail: customer.email,
          status: initialStatus,
          startDate,
          endDate,
          nextBillingDate: dto.autoRenew ? endDate : null,
          planPrice: snapshot.planPrice,
          joiningFee: snapshot.joiningFee,
          taxPercentage: snapshot.taxPercentage,
          amountPaid: snapshot.amountPaid,
          currency: snapshot.currency,
          autoRenew: dto.autoRenew ?? false,
          createdBy: actor.id,
          updatedBy: actor.id,
        },
      });

      await this.writeEvent(tx, {
        tenantId: actor.tenantId,
        subscriptionId: subscription.id,
        eventType: SubscriptionLifecycleEventType.CREATED,
        fromStatus: null,
        toStatus: initialStatus,
        toPlanId: plan.id,
        metadata: {
          planPrice: snapshot.planPrice.toString(),
          amountPaid: snapshot.amountPaid.toString(),
          startDate: startDate.toISOString(),
          endDate: endDate.toISOString(),
        },
        createdBy: actor.id,
      });

      return subscription;
    });

    this.logger.log(
      `Subscription created subscriptionId=${created.id} tenantId=${actor.tenantId} actorUserId=${actor.id}`,
    );

    await this.publishStatusChanged(actor.tenantId, created, null);

    return toSubscriptionResponseDto(created);
  }

  async freeze(
    actor: AuthenticatedUser,
    subscriptionId: string,
    dto: FreezeSubscriptionDto,
  ): Promise<SubscriptionResponseDto> {
    const subscription = await this.validation.getActiveOrThrow(
      actor.tenantId,
      subscriptionId,
    );
    this.validation.assertTransition(
      subscription.status,
      SubscriptionStatus.FROZEN,
    );

    const plan = await this.loadPlan(
      actor.tenantId,
      subscription.membershipPlanId,
    );
    const today = startOfUtcDay(new Date());
    const requestedDays = dto.days ?? 1;
    this.validation.resolveFreezeAllowance(
      subscription,
      plan,
      today,
      requestedDays,
    );

    const freezeEndDate = dto.days ? addUtcDays(today, dto.days) : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      const frozen = await tx.subscription.update({
        where: { id: subscription.id },
        data: {
          status: SubscriptionStatus.FROZEN,
          freezeStartDate: today,
          freezeEndDate,
          updatedBy: actor.id,
        },
      });

      await this.writeEvent(tx, {
        tenantId: actor.tenantId,
        subscriptionId: subscription.id,
        eventType: SubscriptionLifecycleEventType.FROZEN,
        fromStatus: SubscriptionStatus.ACTIVE,
        toStatus: SubscriptionStatus.FROZEN,
        metadata: {
          freezeStartDate: today.toISOString(),
          freezeEndDate: freezeEndDate?.toISOString() ?? null,
          requestedDays: dto.days ?? null,
        },
        createdBy: actor.id,
      });

      return frozen;
    });

    await this.publishStatusChanged(
      actor.tenantId,
      updated,
      SubscriptionStatus.ACTIVE,
    );

    return toSubscriptionResponseDto(updated);
  }

  async unfreeze(
    actor: AuthenticatedUser,
    subscriptionId: string,
  ): Promise<SubscriptionResponseDto> {
    const subscription = await this.validation.getActiveOrThrow(
      actor.tenantId,
      subscriptionId,
    );
    this.validation.assertTransition(
      subscription.status,
      SubscriptionStatus.ACTIVE,
    );

    if (!subscription.freezeStartDate) {
      throw new BadRequestException({
        message: 'Subscription freeze start date is missing',
        errorCode: ErrorCode.SUBSCRIPTION_INVALID_TRANSITION,
      });
    }

    const today = startOfUtcDay(new Date());
    const plan = await this.loadPlan(
      actor.tenantId,
      subscription.membershipPlanId,
    );
    const frozenDays = Math.max(
      1,
      diffUtcDays(subscription.freezeStartDate, today),
    );

    const allowance = this.validation.resolveFreezeAllowance(
      subscription,
      plan,
      today,
      frozenDays,
    );
    const totalUsed = allowance.freezeDaysUsedYear + frozenDays;
    const newEndDate = addUtcDays(subscription.endDate, frozenDays);

    const updated = await this.prisma.$transaction(async (tx) => {
      const active = await tx.subscription.update({
        where: { id: subscription.id },
        data: {
          status: SubscriptionStatus.ACTIVE,
          endDate: newEndDate,
          freezeStartDate: null,
          freezeEndDate: null,
          freezeDaysUsedYear: totalUsed,
          freezeUsageYear: allowance.freezeUsageYear,
          nextBillingDate: subscription.autoRenew ? newEndDate : null,
          updatedBy: actor.id,
        },
      });

      await this.writeEvent(tx, {
        tenantId: actor.tenantId,
        subscriptionId: subscription.id,
        eventType: SubscriptionLifecycleEventType.UNFROZEN,
        fromStatus: SubscriptionStatus.FROZEN,
        toStatus: SubscriptionStatus.ACTIVE,
        metadata: {
          frozenDays,
          previousEndDate: subscription.endDate.toISOString(),
          newEndDate: newEndDate.toISOString(),
        },
        createdBy: actor.id,
      });

      return active;
    });

    await this.publishStatusChanged(
      actor.tenantId,
      updated,
      SubscriptionStatus.FROZEN,
    );

    return toSubscriptionResponseDto(updated);
  }

  async cancel(
    actor: AuthenticatedUser,
    subscriptionId: string,
    dto: CancelSubscriptionDto,
  ): Promise<SubscriptionResponseDto> {
    const subscription = await this.validation.getActiveOrThrow(
      actor.tenantId,
      subscriptionId,
    );
    this.validation.assertTransition(
      subscription.status,
      SubscriptionStatus.CANCELLED,
    );

    const cancelledAt = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const cancelled = await tx.subscription.update({
        where: { id: subscription.id },
        data: {
          status: SubscriptionStatus.CANCELLED,
          cancelledAt,
          cancellationReason: dto.reason?.trim() || null,
          autoRenew: false,
          nextBillingDate: null,
          freezeStartDate: null,
          freezeEndDate: null,
          updatedBy: actor.id,
        },
      });

      await this.writeEvent(tx, {
        tenantId: actor.tenantId,
        subscriptionId: subscription.id,
        eventType: SubscriptionLifecycleEventType.CANCELLED,
        fromStatus: subscription.status,
        toStatus: SubscriptionStatus.CANCELLED,
        metadata: { reason: dto.reason?.trim() || null },
        createdBy: actor.id,
      });

      return cancelled;
    });

    this.logger.log(
      `Subscription cancelled subscriptionId=${subscriptionId} tenantId=${actor.tenantId} actorUserId=${actor.id}`,
    );

    await this.publishStatusChanged(
      actor.tenantId,
      updated,
      subscription.status,
    );

    return toSubscriptionResponseDto(updated);
  }

  async renew(
    actor: AuthenticatedUser,
    subscriptionId: string,
  ): Promise<SubscriptionResponseDto> {
    const subscription = await this.validation.getActiveOrThrow(
      actor.tenantId,
      subscriptionId,
    );

    if (
      subscription.status !== SubscriptionStatus.ACTIVE &&
      subscription.status !== SubscriptionStatus.EXPIRED
    ) {
      throw new BadRequestException({
        message: 'Only ACTIVE or EXPIRED subscriptions can be renewed',
        errorCode: ErrorCode.SUBSCRIPTION_INVALID_TRANSITION,
      });
    }

    if (subscription.status === SubscriptionStatus.EXPIRED) {
      this.validation.assertTransition(
        subscription.status,
        SubscriptionStatus.ACTIVE,
      );
    }

    const plan = await this.validation.getUsablePlanOrThrow(
      actor.tenantId,
      subscription.membershipPlanId,
    );
    await this.validation.assertPlanHasCapacity(
      actor.tenantId,
      plan,
      subscription.id,
    );

    const today = startOfUtcDay(new Date());
    const renewFrom =
      subscription.status === SubscriptionStatus.ACTIVE &&
      subscription.endDate > today
        ? startOfUtcDay(subscription.endDate)
        : today;
    const newEndDate = addDuration(renewFrom, plan.duration, plan.durationUnit);
    const snapshot = this.pricing.snapshotFromPlan({
      plan,
      includeJoiningFee: false,
    });

    const updated = await this.prisma.$transaction(async (tx) => {
      const renewedResult = await tx.subscription.updateMany({
        where: {
          id: subscription.id,
          tenantId: actor.tenantId,
          status: {
            in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.EXPIRED],
          },
          deletedAt: null,
        },
        data: {
          status: SubscriptionStatus.ACTIVE,
          endDate: newEndDate,
          planPrice: snapshot.planPrice,
          joiningFee: snapshot.joiningFee,
          taxPercentage: snapshot.taxPercentage,
          amountPaid: snapshot.amountPaid,
          currency: snapshot.currency,
          nextBillingDate: subscription.autoRenew ? newEndDate : null,
          updatedBy: actor.id,
        },
      });

      if (renewedResult.count === 0) {
        throw new BadRequestException({
          message: 'Subscription could not be renewed due to concurrent change',
          errorCode: ErrorCode.SUBSCRIPTION_INVALID_TRANSITION,
        });
      }

      const renewed = await tx.subscription.findFirstOrThrow({
        where: { id: subscription.id, tenantId: actor.tenantId },
      });

      await this.writeEvent(tx, {
        tenantId: actor.tenantId,
        subscriptionId: subscription.id,
        eventType: SubscriptionLifecycleEventType.RENEWED,
        fromStatus: subscription.status,
        toStatus: SubscriptionStatus.ACTIVE,
        metadata: {
          renewFrom: renewFrom.toISOString(),
          newEndDate: newEndDate.toISOString(),
          amountPaid: snapshot.amountPaid.toString(),
        },
        createdBy: actor.id,
      });

      return renewed;
    });

    return toSubscriptionResponseDto(updated);
  }

  async upgrade(
    actor: AuthenticatedUser,
    subscriptionId: string,
    dto: ChangePlanDto,
  ): Promise<SubscriptionResponseDto> {
    return this.changePlan(actor, subscriptionId, dto, 'upgrade');
  }

  async downgrade(
    actor: AuthenticatedUser,
    subscriptionId: string,
    dto: ChangePlanDto,
  ): Promise<SubscriptionResponseDto> {
    return this.changePlan(actor, subscriptionId, dto, 'downgrade');
  }

  private async changePlan(
    actor: AuthenticatedUser,
    subscriptionId: string,
    dto: ChangePlanDto,
    direction: 'upgrade' | 'downgrade',
  ): Promise<SubscriptionResponseDto> {
    const subscription = await this.validation.getActiveOrThrow(
      actor.tenantId,
      subscriptionId,
    );

    if (subscription.status !== SubscriptionStatus.ACTIVE) {
      throw new BadRequestException({
        message: `Only ACTIVE subscriptions can be ${direction}d`,
        errorCode: ErrorCode.SUBSCRIPTION_INVALID_TRANSITION,
      });
    }

    if (dto.membershipPlanId === subscription.membershipPlanId) {
      throw new BadRequestException({
        message: 'Target plan must differ from the current plan',
        errorCode: ErrorCode.SUBSCRIPTION_INVALID_PLAN_CHANGE,
      });
    }

    const targetPlan = await this.validation.getUsablePlanOrThrow(
      actor.tenantId,
      dto.membershipPlanId,
    );
    await this.validation.assertPlanHasCapacity(
      actor.tenantId,
      targetPlan,
      subscription.id,
    );

    const currentPrice = new Prisma.Decimal(subscription.planPrice.toString());
    const targetPrice = new Prisma.Decimal(targetPlan.price.toString());

    if (
      direction === 'upgrade' &&
      !this.pricing.isUpgrade(currentPrice, targetPrice)
    ) {
      throw new BadRequestException({
        message: 'Target plan price must be greater than current plan price',
        errorCode: ErrorCode.SUBSCRIPTION_INVALID_PLAN_CHANGE,
      });
    }

    if (
      direction === 'downgrade' &&
      !this.pricing.isDowngrade(currentPrice, targetPrice)
    ) {
      throw new BadRequestException({
        message: 'Target plan price must be less than current plan price',
        errorCode: ErrorCode.SUBSCRIPTION_INVALID_PLAN_CHANGE,
      });
    }

    /**
     * Immediate switch: restart term from today using the target plan duration.
     * Full target plan price (no joining fee) is snapshotted; no proration.
     */
    const today = startOfUtcDay(new Date());
    const newEndDate = addDuration(
      today,
      targetPlan.duration,
      targetPlan.durationUnit,
    );
    const snapshot = this.pricing.snapshotFromPlan({
      plan: targetPlan,
      includeJoiningFee: false,
    });

    const eventType =
      direction === 'upgrade'
        ? SubscriptionLifecycleEventType.UPGRADED
        : SubscriptionLifecycleEventType.DOWNGRADED;

    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.subscription.update({
        where: { id: subscription.id },
        data: {
          membershipPlanId: targetPlan.id,
          startDate: today,
          endDate: newEndDate,
          planPrice: snapshot.planPrice,
          joiningFee: snapshot.joiningFee,
          taxPercentage: snapshot.taxPercentage,
          amountPaid: snapshot.amountPaid,
          currency: snapshot.currency,
          nextBillingDate: subscription.autoRenew ? newEndDate : null,
          updatedBy: actor.id,
        },
      });

      await this.writeEvent(tx, {
        tenantId: actor.tenantId,
        subscriptionId: subscription.id,
        eventType,
        fromStatus: SubscriptionStatus.ACTIVE,
        toStatus: SubscriptionStatus.ACTIVE,
        fromPlanId: subscription.membershipPlanId,
        toPlanId: targetPlan.id,
        metadata: {
          previousPlanPrice: currentPrice.toString(),
          newPlanPrice: snapshot.planPrice.toString(),
          amountPaid: snapshot.amountPaid.toString(),
          newEndDate: newEndDate.toISOString(),
          pricingMode: 'immediate_switch_no_proration',
        },
        createdBy: actor.id,
      });

      return changed;
    });

    return toSubscriptionResponseDto(updated);
  }

  private async publishStatusChanged(
    tenantId: string,
    subscription: Subscription,
    previousStatus: SubscriptionStatus | null,
  ): Promise<void> {
    const plan = await this.prisma.membershipPlan.findFirst({
      where: { id: subscription.membershipPlanId, tenantId },
      select: { name: true },
    });

    await this.events.publish(
      DOMAIN_EVENTS.SUBSCRIPTION_STATUS_CHANGED,
      tenantId,
      {
        subscriptionId: subscription.id,
        previousStatus,
        status: subscription.status,
        membershipPlanId: subscription.membershipPlanId,
        planName: plan?.name ?? '',
        endDate: subscription.endDate.toISOString(),
      },
    );
  }

  private async loadPlan(
    tenantId: string,
    planId: string,
  ): Promise<MembershipPlan> {
    const plan = await this.prisma.membershipPlan.findFirst({
      where: { id: planId, tenantId, deletedAt: null },
    });
    if (!plan) {
      throw new BadRequestException({
        message: 'Membership plan not found for subscription',
        errorCode: ErrorCode.MEMBERSHIP_PLAN_NOT_FOUND,
      });
    }
    return plan;
  }

  private async writeEvent(
    tx: Prisma.TransactionClient,
    data: {
      tenantId: string;
      subscriptionId: string;
      eventType: SubscriptionLifecycleEventType;
      fromStatus: SubscriptionStatus | null;
      toStatus: SubscriptionStatus | null;
      fromPlanId?: string | null;
      toPlanId?: string | null;
      metadata?: Prisma.InputJsonValue;
      createdBy: string;
    },
  ): Promise<void> {
    await tx.subscriptionLifecycleEvent.create({
      data: {
        tenantId: data.tenantId,
        subscriptionId: data.subscriptionId,
        eventType: data.eventType,
        fromStatus: data.fromStatus,
        toStatus: data.toStatus,
        fromPlanId: data.fromPlanId ?? null,
        toPlanId: data.toPlanId ?? null,
        metadata: data.metadata,
        createdBy: data.createdBy,
      },
    });
  }
}
