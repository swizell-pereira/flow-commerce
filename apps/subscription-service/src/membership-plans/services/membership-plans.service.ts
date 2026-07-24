import { Injectable, Logger } from '@nestjs/common';
import { MembershipPlan, MembershipPlanStatus } from '@prisma/client';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import { ErrorCode } from '../../common/constants/error-codes';
import { DomainEventBus } from '../../messaging/domain-event.bus';
import { DOMAIN_EVENTS } from '../../messaging/domain-events';
import type { ResponsePayload } from '../../common/interfaces/api-response.interface';
import { throwIfUniqueConstraint } from '../../common/utils/prisma-errors.util';
import { uniqueSafeDeletedValue } from '../../common/utils/soft-delete.util';
import { updateTenantScoped } from '../../common/utils/tenant-write.util';
import { PrismaService } from '../../database/prisma.service';
import { CreateMembershipPlanDto } from '../dto/create-membership-plan.dto';
import { MembershipPlanQueryDto } from '../dto/membership-plan-query.dto';
import { MembershipPlanResponseDto } from '../dto/membership-plan-response.dto';
import { UpdateMembershipPlanDto } from '../dto/update-membership-plan.dto';
import { toMembershipPlanResponseDto } from '../mappers/membership-plan.mapper';
import { MembershipPlanAccessPolicy } from '../policies/membership-plan-access.policy';
import { MembershipPlanPricingService } from './membership-plan-pricing.service';
import { MembershipPlanSearchService } from './membership-plan-search.service';
import { MembershipPlanValidationService } from './membership-plan-validation.service';

@Injectable()
export class MembershipPlansService {
  private readonly logger = new Logger(MembershipPlansService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly validation: MembershipPlanValidationService,
    private readonly pricing: MembershipPlanPricingService,
    private readonly searchService: MembershipPlanSearchService,
    private readonly accessPolicy: MembershipPlanAccessPolicy,
    private readonly events: DomainEventBus,
  ) {}

  findMany(
    actor: AuthenticatedUser,
    query: MembershipPlanQueryDto,
  ): Promise<ResponsePayload<MembershipPlanResponseDto[]>> {
    this.accessPolicy.assertCanRead(actor);
    return this.searchService.search(actor.tenantId, query);
  }

  async findOne(
    actor: AuthenticatedUser,
    planId: string,
  ): Promise<MembershipPlanResponseDto> {
    this.accessPolicy.assertCanRead(actor);
    const plan = await this.validation.getActiveOrThrow(actor.tenantId, planId);
    return toMembershipPlanResponseDto(plan);
  }

  async create(
    actor: AuthenticatedUser,
    dto: CreateMembershipPlanDto,
  ): Promise<MembershipPlanResponseDto> {
    this.accessPolicy.assertCanWrite(actor);
    await this.validation.assertNameAvailable(actor.tenantId, dto.name);

    const pricing = this.pricing.normalize({
      price: dto.price,
      joiningFee: dto.joiningFee,
      taxPercentage: dto.taxPercentage,
    });

    try {
      const plan = await this.prisma.membershipPlan.create({
        data: {
          tenantId: actor.tenantId,
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          duration: dto.duration,
          durationUnit: dto.durationUnit,
          price: pricing.price,
          joiningFee: pricing.joiningFee,
          currency: (dto.currency ?? 'INR').toUpperCase(),
          status: dto.status ?? MembershipPlanStatus.ACTIVE,
          maxVisitsPerDay: dto.maxVisitsPerDay ?? null,
          maxActiveMembers: dto.maxActiveMembers ?? null,
          freezeAllowed: dto.freezeAllowed ?? false,
          freezeDaysPerYear: dto.freezeDaysPerYear ?? 0,
          cancellationNoticeDays: dto.cancellationNoticeDays ?? 0,
          taxPercentage: pricing.taxPercentage,
          displayOrder: dto.displayOrder ?? 0,
          createdBy: actor.id,
          updatedBy: actor.id,
        },
      });

      this.logger.log(
        `Membership plan created planId=${plan.id} tenantId=${actor.tenantId} actorUserId=${actor.id}`,
      );

      await this.events.publish(
        DOMAIN_EVENTS.MEMBERSHIP_PLAN_UPSERTED,
        actor.tenantId,
        {
          membershipPlanId: plan.id,
          name: plan.name,
          status: plan.status,
        },
      );

      return toMembershipPlanResponseDto(plan);
    } catch (error) {
      throwIfUniqueConstraint(
        error,
        'Membership plan name already exists for this tenant',
        ErrorCode.MEMBERSHIP_PLAN_ALREADY_EXISTS,
      );
    }
  }

  async update(
    actor: AuthenticatedUser,
    planId: string,
    dto: UpdateMembershipPlanDto,
  ): Promise<MembershipPlanResponseDto> {
    this.accessPolicy.assertCanWrite(actor);
    const existing = await this.validation.getActiveOrThrow(
      actor.tenantId,
      planId,
    );

    if (dto.name !== undefined) {
      await this.validation.assertNameAvailable(
        actor.tenantId,
        dto.name,
        planId,
      );
    }

    const data: Record<string, unknown> = {
      updatedBy: actor.id,
    };

    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.description !== undefined) {
      data.description = dto.description.trim() || null;
    }
    if (dto.duration !== undefined) data.duration = dto.duration;
    if (dto.durationUnit !== undefined) data.durationUnit = dto.durationUnit;
    if (dto.currency !== undefined) data.currency = dto.currency.toUpperCase();
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.maxVisitsPerDay !== undefined) {
      data.maxVisitsPerDay = dto.maxVisitsPerDay;
    }
    if (dto.maxActiveMembers !== undefined) {
      data.maxActiveMembers = dto.maxActiveMembers;
    }
    if (dto.freezeAllowed !== undefined) data.freezeAllowed = dto.freezeAllowed;
    if (dto.freezeDaysPerYear !== undefined) {
      data.freezeDaysPerYear = dto.freezeDaysPerYear;
    }
    if (dto.cancellationNoticeDays !== undefined) {
      data.cancellationNoticeDays = dto.cancellationNoticeDays;
    }
    if (dto.displayOrder !== undefined) data.displayOrder = dto.displayOrder;

    if (
      dto.price !== undefined ||
      dto.joiningFee !== undefined ||
      dto.taxPercentage !== undefined
    ) {
      const pricing = this.pricing.normalize({
        price: dto.price ?? Number(existing.price),
        joiningFee: dto.joiningFee ?? Number(existing.joiningFee),
        taxPercentage: dto.taxPercentage ?? Number(existing.taxPercentage),
      });
      data.price = pricing.price;
      data.joiningFee = pricing.joiningFee;
      data.taxPercentage = pricing.taxPercentage;
    }

    try {
      const updated = await updateTenantScoped<MembershipPlan>(
        this.prisma.membershipPlan,
        {
          id: planId,
          tenantId: actor.tenantId,
          data,
          notFoundMessage: 'Membership plan not found',
          notFoundCode: ErrorCode.MEMBERSHIP_PLAN_NOT_FOUND,
        },
      );

      this.logger.log(
        `Membership plan updated planId=${planId} tenantId=${actor.tenantId} actorUserId=${actor.id}`,
      );

      await this.events.publish(
        DOMAIN_EVENTS.MEMBERSHIP_PLAN_UPSERTED,
        actor.tenantId,
        {
          membershipPlanId: updated.id,
          name: updated.name,
          status: updated.status,
        },
      );

      return toMembershipPlanResponseDto(updated);
    } catch (error) {
      throwIfUniqueConstraint(
        error,
        'Membership plan name already exists for this tenant',
        ErrorCode.MEMBERSHIP_PLAN_ALREADY_EXISTS,
      );
    }
  }

  async softDelete(
    actor: AuthenticatedUser,
    planId: string,
  ): Promise<MembershipPlanResponseDto> {
    this.accessPolicy.assertCanWrite(actor);
    const existing = await this.validation.getActiveOrThrow(
      actor.tenantId,
      planId,
    );
    await this.validation.assertCanSoftDelete(actor.tenantId, planId);

    const deleted = await updateTenantScoped<MembershipPlan>(
      this.prisma.membershipPlan,
      {
        id: planId,
        tenantId: actor.tenantId,
        data: {
          deletedAt: new Date(),
          status: MembershipPlanStatus.INACTIVE,
          name: uniqueSafeDeletedValue(existing.name, planId),
          updatedBy: actor.id,
        },
        notFoundMessage: 'Membership plan not found',
        notFoundCode: ErrorCode.MEMBERSHIP_PLAN_NOT_FOUND,
      },
    );

    this.logger.log(
      `Membership plan soft-deleted planId=${planId} tenantId=${actor.tenantId} actorUserId=${actor.id}`,
    );

    await this.events.publish(
      DOMAIN_EVENTS.MEMBERSHIP_PLAN_UPSERTED,
      actor.tenantId,
      {
        membershipPlanId: deleted.id,
        name: existing.name,
        status: deleted.status,
        deletedAt: deleted.deletedAt?.toISOString() ?? new Date().toISOString(),
      },
    );

    return toMembershipPlanResponseDto(deleted);
  }
}
