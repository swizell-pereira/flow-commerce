import { Injectable, Logger } from '@nestjs/common';
import { Prisma, SubscriptionLifecycleEventType } from '@prisma/client';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import type { ResponsePayload } from '../../common/interfaces/api-response.interface';
import { PrismaService } from '../../database/prisma.service';
import { CancelSubscriptionDto } from '../dto/cancel-subscription.dto';
import { ChangePlanDto } from '../dto/change-plan.dto';
import { CreateSubscriptionDto } from '../dto/create-subscription.dto';
import { FreezeSubscriptionDto } from '../dto/freeze-subscription.dto';
import { SubscriptionQueryDto } from '../dto/subscription-query.dto';
import { SubscriptionResponseDto } from '../dto/subscription-response.dto';
import { UpdateSubscriptionDto } from '../dto/update-subscription.dto';
import { toSubscriptionResponseDto } from '../mappers/subscription.mapper';
import { SubscriptionAccessPolicy } from '../policies/subscription-access.policy';
import { SubscriptionLifecycleService } from './subscription-lifecycle.service';
import { SubscriptionSearchService } from './subscription-search.service';
import { SubscriptionValidationService } from './subscription-validation.service';

/**
 * Facade for subscription reads/updates. Lifecycle workflows live in
 * SubscriptionLifecycleService.
 */
@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly accessPolicy: SubscriptionAccessPolicy,
    private readonly validation: SubscriptionValidationService,
    private readonly searchService: SubscriptionSearchService,
    private readonly lifecycle: SubscriptionLifecycleService,
  ) {}

  findMany(
    actor: AuthenticatedUser,
    query: SubscriptionQueryDto,
  ): Promise<ResponsePayload<SubscriptionResponseDto[]>> {
    this.accessPolicy.assertCanRead(actor);
    return this.searchService.search(actor.tenantId, query);
  }

  async findOne(
    actor: AuthenticatedUser,
    subscriptionId: string,
  ): Promise<SubscriptionResponseDto> {
    this.accessPolicy.assertCanRead(actor);
    const subscription = await this.validation.getActiveOrThrow(
      actor.tenantId,
      subscriptionId,
    );
    return toSubscriptionResponseDto(subscription);
  }

  create(
    actor: AuthenticatedUser,
    dto: CreateSubscriptionDto,
  ): Promise<SubscriptionResponseDto> {
    this.accessPolicy.assertCanCreate(actor);
    return this.lifecycle.create(actor, dto);
  }

  async update(
    actor: AuthenticatedUser,
    subscriptionId: string,
    dto: UpdateSubscriptionDto,
  ): Promise<SubscriptionResponseDto> {
    this.accessPolicy.assertCanManage(actor);
    const existing = await this.validation.getActiveOrThrow(
      actor.tenantId,
      subscriptionId,
    );
    this.validation.assertNotCancelled(existing);

    const data: Prisma.SubscriptionUpdateInput = {
      updatedBy: actor.id,
    };

    if (dto.autoRenew !== undefined) {
      data.autoRenew = dto.autoRenew;
      if (!dto.autoRenew) {
        data.nextBillingDate = null;
      } else if (dto.nextBillingDate === undefined) {
        data.nextBillingDate = existing.endDate;
      }
    }

    if (dto.nextBillingDate !== undefined) {
      data.nextBillingDate = dto.nextBillingDate
        ? new Date(dto.nextBillingDate)
        : null;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.subscription.update({
        where: { id: subscriptionId },
        data,
      });

      await tx.subscriptionLifecycleEvent.create({
        data: {
          tenantId: actor.tenantId,
          subscriptionId,
          eventType: SubscriptionLifecycleEventType.UPDATED,
          fromStatus: existing.status,
          toStatus: existing.status,
          metadata: {
            autoRenew: dto.autoRenew ?? null,
            nextBillingDate: dto.nextBillingDate ?? null,
          },
          createdBy: actor.id,
        },
      });

      return row;
    });

    this.logger.log(
      `Subscription updated subscriptionId=${subscriptionId} tenantId=${actor.tenantId} actorUserId=${actor.id}`,
    );

    return toSubscriptionResponseDto(updated);
  }

  freeze(
    actor: AuthenticatedUser,
    subscriptionId: string,
    dto: FreezeSubscriptionDto,
  ): Promise<SubscriptionResponseDto> {
    this.accessPolicy.assertCanOperate(actor);
    return this.lifecycle.freeze(actor, subscriptionId, dto);
  }

  unfreeze(
    actor: AuthenticatedUser,
    subscriptionId: string,
  ): Promise<SubscriptionResponseDto> {
    this.accessPolicy.assertCanOperate(actor);
    return this.lifecycle.unfreeze(actor, subscriptionId);
  }

  cancel(
    actor: AuthenticatedUser,
    subscriptionId: string,
    dto: CancelSubscriptionDto,
  ): Promise<SubscriptionResponseDto> {
    this.accessPolicy.assertCanManage(actor);
    return this.lifecycle.cancel(actor, subscriptionId, dto);
  }

  renew(
    actor: AuthenticatedUser,
    subscriptionId: string,
  ): Promise<SubscriptionResponseDto> {
    this.accessPolicy.assertCanOperate(actor);
    return this.lifecycle.renew(actor, subscriptionId);
  }

  upgrade(
    actor: AuthenticatedUser,
    subscriptionId: string,
    dto: ChangePlanDto,
  ): Promise<SubscriptionResponseDto> {
    this.accessPolicy.assertCanManage(actor);
    return this.lifecycle.upgrade(actor, subscriptionId, dto);
  }

  downgrade(
    actor: AuthenticatedUser,
    subscriptionId: string,
    dto: ChangePlanDto,
  ): Promise<SubscriptionResponseDto> {
    this.accessPolicy.assertCanManage(actor);
    return this.lifecycle.downgrade(actor, subscriptionId, dto);
  }
}
