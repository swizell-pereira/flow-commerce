import {
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { CancelSubscriptionDto } from '../dto/cancel-subscription.dto';
import { ChangePlanDto } from '../dto/change-plan.dto';
import { CreateSubscriptionDto } from '../dto/create-subscription.dto';
import { FreezeSubscriptionDto } from '../dto/freeze-subscription.dto';
import { SubscriptionQueryDto } from '../dto/subscription-query.dto';
import { UpdateSubscriptionDto } from '../dto/update-subscription.dto';

export interface SubscriptionSnapshotResponse {
  id: string;
  customerId: string;
  status: string;
  amountPaid: string;
  planPrice: string;
  taxPercentage: number;
  currency: string;
  customer: { firstName: string; lastName: string; email: string };
}

export type SubscriptionGrantResponse =
  | {
      allowed: true;
      subscriptionId: string;
      endDate: string;
      membershipPlanId: string;
      membershipPlan: {
        id: string;
        status: string;
        maxVisitsPerDay: number | null;
        maxActiveMembers: number | null;
      };
    }
  | {
      allowed: false;
      reason:
        | 'NO_ACTIVE_SUBSCRIPTION'
        | 'MEMBERSHIP_PLAN_INACTIVE'
        | 'SUBSCRIPTION_FROZEN'
        | 'SUBSCRIPTION_CANCELLED'
        | 'SUBSCRIPTION_EXPIRED';
      subscriptionId?: string;
    };

/**
 * Strangler client for subscription-service (port 3006):
 * - Public REST calls forward the caller's JWT (dual-mode facade).
 * - Internal calls (snapshot/grant/has-live) use the shared internal API key.
 */
@Injectable()
export class SubscriptionsRemoteClient {
  private readonly logger = new Logger(SubscriptionsRemoteClient.name);

  constructor(private readonly config: ConfigService) {}

  isEnabled(): boolean {
    return Boolean(this.config.get<string>('SUBSCRIPTION_SERVICE_URL'));
  }

  findMany(
    _actor: AuthenticatedUser,
    query: SubscriptionQueryDto,
    authHeader?: string,
  ) {
    return this.forward(
      'GET',
      `/api/v1/subscriptions${this.toQuery(query)}`,
      authHeader,
    );
  }

  findOne(_actor: AuthenticatedUser, id: string, authHeader?: string) {
    return this.forward('GET', `/api/v1/subscriptions/${id}`, authHeader);
  }

  create(
    _actor: AuthenticatedUser,
    dto: CreateSubscriptionDto,
    authHeader?: string,
  ) {
    return this.forward('POST', '/api/v1/subscriptions', authHeader, dto);
  }

  update(
    _actor: AuthenticatedUser,
    id: string,
    dto: UpdateSubscriptionDto,
    authHeader?: string,
  ) {
    return this.forward(
      'PATCH',
      `/api/v1/subscriptions/${id}`,
      authHeader,
      dto,
    );
  }

  freeze(
    _actor: AuthenticatedUser,
    id: string,
    dto: FreezeSubscriptionDto,
    authHeader?: string,
  ) {
    return this.forward(
      'POST',
      `/api/v1/subscriptions/${id}/freeze`,
      authHeader,
      dto,
    );
  }

  unfreeze(_actor: AuthenticatedUser, id: string, authHeader?: string) {
    return this.forward(
      'POST',
      `/api/v1/subscriptions/${id}/unfreeze`,
      authHeader,
    );
  }

  cancel(
    _actor: AuthenticatedUser,
    id: string,
    dto: CancelSubscriptionDto,
    authHeader?: string,
  ) {
    return this.forward(
      'POST',
      `/api/v1/subscriptions/${id}/cancel`,
      authHeader,
      dto,
    );
  }

  renew(_actor: AuthenticatedUser, id: string, authHeader?: string) {
    return this.forward(
      'POST',
      `/api/v1/subscriptions/${id}/renew`,
      authHeader,
    );
  }

  upgrade(
    _actor: AuthenticatedUser,
    id: string,
    dto: ChangePlanDto,
    authHeader?: string,
  ) {
    return this.forward(
      'POST',
      `/api/v1/subscriptions/${id}/upgrade`,
      authHeader,
      dto,
    );
  }

  downgrade(
    _actor: AuthenticatedUser,
    id: string,
    dto: ChangePlanDto,
    authHeader?: string,
  ) {
    return this.forward(
      'POST',
      `/api/v1/subscriptions/${id}/downgrade`,
      authHeader,
      dto,
    );
  }

  /** Money snapshot for payment-service's subscription-snapshot passthrough. */
  async snapshot(
    tenantId: string,
    subscriptionId: string,
  ): Promise<SubscriptionSnapshotResponse> {
    const json = await this.forwardInternal(
      '/api/v1/internal/subscriptions/snapshot',
      { tenantId, subscriptionId },
    );
    return (json as { data: SubscriptionSnapshotResponse }).data;
  }

  /** Active membership grant for attendance eligibility checks. */
  async grant(
    tenantId: string,
    customerId: string,
  ): Promise<SubscriptionGrantResponse> {
    const json = await this.forwardInternal(
      '/api/v1/internal/subscriptions/grant',
      { tenantId, customerId },
    );
    return (json as { data: SubscriptionGrantResponse }).data;
  }

  /** Blocks customer soft-delete while a live subscription exists. */
  async hasLive(tenantId: string, customerId: string): Promise<boolean> {
    const json = await this.forwardInternal(
      '/api/v1/internal/subscriptions/has-live',
      { tenantId, customerId },
    );
    return (json as { data: { hasLive: boolean } }).data.hasLive;
  }

  private toQuery(query: SubscriptionQueryDto): string {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    if (query.pageSize) params.set('pageSize', String(query.pageSize));
    if (query.sortBy) params.set('sortBy', query.sortBy);
    if (query.sortOrder) params.set('sortOrder', query.sortOrder);
    if (query.search) params.set('search', query.search);
    if (query.customerId) params.set('customerId', query.customerId);
    if (query.membershipPlanId) {
      params.set('membershipPlanId', query.membershipPlanId);
    }
    if (query.status) params.set('status', query.status);
    if (query.startDateFrom) params.set('startDateFrom', query.startDateFrom);
    if (query.startDateTo) params.set('startDateTo', query.startDateTo);
    if (query.endDateFrom) params.set('endDateFrom', query.endDateFrom);
    if (query.endDateTo) params.set('endDateTo', query.endDateTo);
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
          (json as object) ?? { message: 'Subscription upstream error' },
          response.status,
        );
      }

      return json;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(
        `Subscription proxy error path=${path}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new ServiceUnavailableException({
        message: 'Subscription service unavailable',
        errorCode: 'SUBSCRIPTION_UNAVAILABLE',
      });
    }
  }

  private async forwardInternal(
    path: string,
    body: unknown,
  ): Promise<unknown> {
    const base = this.config.getOrThrow<string>('SUBSCRIPTION_SERVICE_URL');
    const apiKey = this.config.getOrThrow<string>('INTERNAL_API_KEY');
    const url = new URL(path, base.endsWith('/') ? base : `${base}/`);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'x-internal-api-key': apiKey,
        },
        body: JSON.stringify(body),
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
          (json as object) ?? { message: 'Subscription upstream error' },
          response.status,
        );
      }

      return json;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(
        `Subscription internal proxy error path=${path}: ${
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
