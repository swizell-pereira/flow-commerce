import { Injectable } from '@nestjs/common';
import { Prisma, Subscription } from '@prisma/client';
import { PageDto } from '../../../common/dto/page.dto';
import type { ResponsePayload } from '../../../common/interfaces/api-response.interface';
import {
  buildOrderBy,
  tenantNotDeletedWhere,
} from '../../../common/utils/prisma-query.util';
import { PrismaService } from '../../../database/prisma.service';
import { SUBSCRIPTION_SORT_FIELDS } from '../constants/subscription.constants';
import { SubscriptionQueryDto } from '../dto/subscription-query.dto';
import { SubscriptionResponseDto } from '../dto/subscription-response.dto';
import { toSubscriptionResponseDto } from '../mappers/subscription.mapper';

@Injectable()
export class SubscriptionSearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(
    tenantId: string,
    query: SubscriptionQueryDto,
  ): Promise<ResponsePayload<SubscriptionResponseDto[]>> {
    const where: Prisma.SubscriptionWhereInput = {
      ...tenantNotDeletedWhere(tenantId),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.membershipPlanId
        ? { membershipPlanId: query.membershipPlanId }
        : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.startDateFrom || query.startDateTo
        ? {
            startDate: {
              ...(query.startDateFrom
                ? { gte: new Date(query.startDateFrom) }
                : {}),
              ...(query.startDateTo
                ? { lte: new Date(query.startDateTo) }
                : {}),
            },
          }
        : {}),
      ...(query.endDateFrom || query.endDateTo
        ? {
            endDate: {
              ...(query.endDateFrom
                ? { gte: new Date(query.endDateFrom) }
                : {}),
              ...(query.endDateTo ? { lte: new Date(query.endDateTo) } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              {
                customer: {
                  OR: [
                    {
                      firstName: {
                        contains: query.search,
                        mode: 'insensitive',
                      },
                    },
                    {
                      lastName: {
                        contains: query.search,
                        mode: 'insensitive',
                      },
                    },
                    {
                      email: {
                        contains: query.search,
                        mode: 'insensitive',
                      },
                    },
                  ],
                },
              },
              {
                membershipPlan: {
                  name: { contains: query.search, mode: 'insensitive' },
                },
              },
            ],
          }
        : {}),
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.subscription.count({ where }),
      this.prisma.subscription.findMany({
        where,
        skip: query.skip,
        take: query.pageSize,
        orderBy: buildOrderBy(
          query.sortBy,
          query.sortOrder,
          [...SUBSCRIPTION_SORT_FIELDS],
          'createdAt',
        ),
      }),
    ]);

    return PageDto.of(
      rows.map((row: Subscription) => toSubscriptionResponseDto(row)),
      query,
      total,
    );
  }
}
