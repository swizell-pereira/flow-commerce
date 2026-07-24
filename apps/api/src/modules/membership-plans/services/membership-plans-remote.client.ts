import {
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { CreateMembershipPlanDto } from '../dto/create-membership-plan.dto';
import { MembershipPlanQueryDto } from '../dto/membership-plan-query.dto';
import { UpdateMembershipPlanDto } from '../dto/update-membership-plan.dto';

/**
 * Strangler proxy to subscription-service, which owns membership plans
 * alongside subscriptions. Enabled by the same SUBSCRIPTION_SERVICE_URL.
 */
@Injectable()
export class MembershipPlansRemoteClient {
  private readonly logger = new Logger(MembershipPlansRemoteClient.name);

  constructor(private readonly config: ConfigService) {}

  isEnabled(): boolean {
    return Boolean(this.config.get<string>('SUBSCRIPTION_SERVICE_URL'));
  }

  findMany(
    _actor: AuthenticatedUser,
    query: MembershipPlanQueryDto,
    authHeader?: string,
  ) {
    return this.forward(
      'GET',
      `/api/v1/membership-plans${this.toQuery(query)}`,
      authHeader,
    );
  }

  findOne(_actor: AuthenticatedUser, id: string, authHeader?: string) {
    return this.forward('GET', `/api/v1/membership-plans/${id}`, authHeader);
  }

  create(
    _actor: AuthenticatedUser,
    dto: CreateMembershipPlanDto,
    authHeader?: string,
  ) {
    return this.forward('POST', '/api/v1/membership-plans', authHeader, dto);
  }

  update(
    _actor: AuthenticatedUser,
    id: string,
    dto: UpdateMembershipPlanDto,
    authHeader?: string,
  ) {
    return this.forward(
      'PATCH',
      `/api/v1/membership-plans/${id}`,
      authHeader,
      dto,
    );
  }

  softDelete(_actor: AuthenticatedUser, id: string, authHeader?: string) {
    return this.forward(
      'DELETE',
      `/api/v1/membership-plans/${id}`,
      authHeader,
    );
  }

  private toQuery(query: MembershipPlanQueryDto): string {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    if (query.pageSize) params.set('pageSize', String(query.pageSize));
    if (query.sortBy) params.set('sortBy', query.sortBy);
    if (query.sortOrder) params.set('sortOrder', query.sortOrder);
    if (query.search) params.set('search', query.search);
    if (query.status) params.set('status', query.status);
    if (query.durationUnit) params.set('durationUnit', query.durationUnit);
    if (query.minPrice !== undefined) {
      params.set('minPrice', String(query.minPrice));
    }
    if (query.maxPrice !== undefined) {
      params.set('maxPrice', String(query.maxPrice));
    }
    const qs = params.toString();
    return qs ? `?${qs}` : '';
  }

  private async forward(
    method: string,
    path: string,
    authHeader?: string,
    body?: unknown,
  ): Promise<unknown> {
    const base = this.config.getOrThrow<string>('SUBSCRIPTION_SERVICE_URL');
    const url = new URL(path, base.endsWith('/') ? base : `${base}/`);

    try {
      const response = await fetch(url, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...(authHeader ? { Authorization: authHeader } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });

      const text = await response.text();
      let json: unknown = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = { message: text };
      }

      if (!response.ok) {
        throw new HttpException(
          (json as object) ?? { message: 'Membership plan upstream error' },
          response.status,
        );
      }

      return json;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(
        `Membership plan proxy error path=${path}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new ServiceUnavailableException({
        message: 'Subscription service unavailable',
        errorCode: 'SUBSCRIPTION_UNAVAILABLE',
      });
    }
  }
}
