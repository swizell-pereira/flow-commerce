import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import { RedisService } from '../../redis/redis.service';
import { DashboardRangeQueryDto } from '../dto/dashboard-range-query.dto';
import { DashboardAccessPolicy } from '../policies/dashboard-access.policy';
import { DashboardQueryService } from './dashboard-query.service';

const OVERVIEW_TTL_SECONDS = 30;
const TENANT_TZ_TTL_SECONDS = 300;

@Injectable()
export class DashboardService {
  constructor(
    private readonly accessPolicy: DashboardAccessPolicy,
    private readonly queries: DashboardQueryService,
    private readonly redis: RedisService,
  ) {}

  async getOverview(actor: AuthenticatedUser) {
    this.accessPolicy.assertCanReadOperations(actor);
    const cacheKey = `dashboard:overview:${actor.tenantId}`;
    const cached = await this.redis.getJson<unknown>(cacheKey);
    if (cached) return cached;

    const timezone = await this.resolveTimezone(actor.tenantId);
    const overview = await this.queries.getOverview(actor.tenantId, timezone);
    await this.redis.setJson(cacheKey, overview, OVERVIEW_TTL_SECONDS);
    return overview;
  }

  async getRevenue(actor: AuthenticatedUser, query: DashboardRangeQueryDto) {
    this.accessPolicy.assertCanReadFinance(actor);
    const timezone = await this.resolveTimezone(actor.tenantId);
    return this.queries.getRevenue(actor.tenantId, timezone, query);
  }

  async getMembers(actor: AuthenticatedUser, query: DashboardRangeQueryDto) {
    this.accessPolicy.assertCanReadOperations(actor);
    const timezone = await this.resolveTimezone(actor.tenantId);
    return this.queries.getMembers(actor.tenantId, timezone, query);
  }

  async getAttendance(actor: AuthenticatedUser, query: DashboardRangeQueryDto) {
    this.accessPolicy.assertCanReadOperations(actor);
    const timezone = await this.resolveTimezone(actor.tenantId);
    return this.queries.getAttendance(actor.tenantId, timezone, query);
  }

  async getSubscriptions(
    actor: AuthenticatedUser,
    query: DashboardRangeQueryDto,
  ) {
    this.accessPolicy.assertCanReadFinance(actor);
    const timezone = await this.resolveTimezone(actor.tenantId);
    return this.queries.getSubscriptions(actor.tenantId, timezone, query);
  }

  private async resolveTimezone(tenantId: string): Promise<string> {
    const key = `dashboard:timezone:${tenantId}`;
    const cached = await this.redis.getJson<string>(key);
    if (cached) return cached;
    const timezone = await this.queries.getTimezone(tenantId);
    await this.redis.setJson(key, timezone, TENANT_TZ_TTL_SECONDS);
    return timezone;
  }
}
