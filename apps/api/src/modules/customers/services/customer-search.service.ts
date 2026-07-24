import { Injectable } from '@nestjs/common';
import { Customer, Prisma } from '@prisma/client';
import { PageDto } from '../../../common/dto/page.dto';
import type { ResponsePayload } from '../../../common/interfaces/api-response.interface';
import {
  buildOrderBy,
  buildSearchFilter,
  tenantNotDeletedWhere,
} from '../../../common/utils/prisma-query.util';
import { PrismaService } from '../../../database/prisma.service';
import { CustomerQueryDto } from '../dto/customer-query.dto';
import { CustomerResponseDto } from '../dto/customer-response.dto';
import { toCustomerResponseDto } from '../mappers/customer.mapper';

const CUSTOMER_SORT_FIELDS = [
  'createdAt',
  'firstName',
  'lastName',
  'email',
  'joinedAt',
] as const;

const CUSTOMER_SEARCH_FIELDS = [
  'firstName',
  'lastName',
  'email',
  'phone',
] as const;

@Injectable()
export class CustomerSearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(
    tenantId: string,
    query: CustomerQueryDto,
  ): Promise<ResponsePayload<CustomerResponseDto[]>> {
    const search = buildSearchFilter(query.search, [...CUSTOMER_SEARCH_FIELDS]);

    const where: Prisma.CustomerWhereInput = {
      ...tenantNotDeletedWhere(tenantId),
      ...(query.status ? { status: query.status } : {}),
      ...(search ?? {}),
    };

    const [total, customers] = await this.prisma.$transaction([
      this.prisma.customer.count({ where }),
      this.prisma.customer.findMany({
        where,
        skip: query.skip,
        take: query.pageSize,
        orderBy: buildOrderBy(
          query.sortBy,
          query.sortOrder,
          [...CUSTOMER_SORT_FIELDS],
        ),
      }),
    ]);

    return PageDto.of(
      customers.map((customer: Customer) => toCustomerResponseDto(customer)),
      query,
      total,
    );
  }
}
