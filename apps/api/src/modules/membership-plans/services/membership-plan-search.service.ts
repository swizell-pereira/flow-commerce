import { Injectable } from '@nestjs/common';
import { MembershipPlan, Prisma } from '@prisma/client';
import { PageDto } from '../../../common/dto/page.dto';
import type { ResponsePayload } from '../../../common/interfaces/api-response.interface';
import {
  buildOrderBy,
  buildSearchFilter,
  tenantNotDeletedWhere,
} from '../../../common/utils/prisma-query.util';
import { PrismaService } from '../../../database/prisma.service';
import { MEMBERSHIP_PLAN_SORT_FIELDS } from '../constants/membership-plan.constants';
import { MembershipPlanQueryDto } from '../dto/membership-plan-query.dto';
import { MembershipPlanResponseDto } from '../dto/membership-plan-response.dto';
import { toMembershipPlanResponseDto } from '../mappers/membership-plan.mapper';

@Injectable()
export class MembershipPlanSearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(
    tenantId: string,
    query: MembershipPlanQueryDto,
  ): Promise<ResponsePayload<MembershipPlanResponseDto[]>> {
    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      return PageDto.of([], query, 0);
    }

    const search = buildSearchFilter(query.search, ['name']);

    const where: Prisma.MembershipPlanWhereInput = {
      ...tenantNotDeletedWhere(tenantId),
      ...(query.status ? { status: query.status } : {}),
      ...(query.durationUnit ? { durationUnit: query.durationUnit } : {}),
      ...(query.minPrice !== undefined || query.maxPrice !== undefined
        ? {
            price: {
              ...(query.minPrice !== undefined
                ? { gte: query.minPrice }
                : {}),
              ...(query.maxPrice !== undefined
                ? { lte: query.maxPrice }
                : {}),
            },
          }
        : {}),
      ...(search ?? {}),
    };

    const [total, plans] = await this.prisma.$transaction([
      this.prisma.membershipPlan.count({ where }),
      this.prisma.membershipPlan.findMany({
        where,
        skip: query.skip,
        take: query.pageSize,
        orderBy: buildOrderBy(
          query.sortBy,
          query.sortOrder,
          [...MEMBERSHIP_PLAN_SORT_FIELDS],
          'displayOrder',
        ),
      }),
    ]);

    return PageDto.of(
      plans.map((plan: MembershipPlan) => toMembershipPlanResponseDto(plan)),
      query,
      total,
    );
  }
}
