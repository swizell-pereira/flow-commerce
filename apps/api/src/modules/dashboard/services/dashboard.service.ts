import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { RedisService } from '../../../infrastructure/redis/redis.service';
import { dashboardCacheKey } from '../constants/dashboard.constants';
import { DashboardRangeQueryDto } from '../dto/dashboard-range-query.dto';
import { DashboardAccessPolicy } from '../policies/dashboard-access.policy';
import { AttendanceAnalyticsService } from './attendance-analytics.service';
import { DashboardContextService } from './dashboard-context.service';
import { DashboardOverviewService } from './dashboard-overview.service';
import { DashboardRemoteClient } from './dashboard-remote.client';
import { MemberAnalyticsService } from './member-analytics.service';
import { RevenueAnalyticsService } from './revenue-analytics.service';
import { SubscriptionAnalyticsService } from './subscription-analytics.service';

const OVERVIEW_TTL_SECONDS = 30;
const TENANT_TZ_TTL_SECONDS = 300;

/**
 * Dual-mode facade:
 * - DASHBOARD_SERVICE_URL set → HTTP strangler to dashboard-service
 * - unset → local Prisma analytics (dev / e2e)
 */
@Injectable()
export class DashboardService {
  constructor(
    private readonly accessPolicy: DashboardAccessPolicy,
    private readonly context: DashboardContextService,
    private readonly overviewService: DashboardOverviewService,
    private readonly revenueService: RevenueAnalyticsService,
    private readonly memberService: MemberAnalyticsService,
    private readonly attendanceService: AttendanceAnalyticsService,
    private readonly subscriptionService: SubscriptionAnalyticsService,
    private readonly redis: RedisService,
    private readonly remote: DashboardRemoteClient,
  ) {}

  async getOverview(actor: AuthenticatedUser, authHeader?: string) {
    this.accessPolicy.assertCanReadOperations(actor);
    if (this.remote.isEnabled()) {
      return this.remote.getOverview(actor, authHeader);
    }

    const cacheKey = dashboardCacheKey('overview', actor.tenantId);
    const cached = await this.redis.getJson<unknown>(cacheKey);
    if (cached) {
      return cached;
    }

    const timezone = await this.resolveTimezone(actor.tenantId);
    const overview = await this.overviewService.getOverview(
      actor.tenantId,
      timezone,
    );
    await this.redis.setJson(cacheKey, overview, OVERVIEW_TTL_SECONDS);
    return overview;
  }

  async getRevenue(
    actor: AuthenticatedUser,
    query: DashboardRangeQueryDto,
    authHeader?: string,
  ) {
    this.accessPolicy.assertCanReadFinance(actor);
    if (this.remote.isEnabled()) {
      return this.remote.getRevenue(actor, query, authHeader);
    }
    const timezone = await this.resolveTimezone(actor.tenantId);
    return this.revenueService.getRevenue(actor.tenantId, timezone, query);
  }

  async getMembers(
    actor: AuthenticatedUser,
    query: DashboardRangeQueryDto,
    authHeader?: string,
  ) {
    this.accessPolicy.assertCanReadOperations(actor);
    if (this.remote.isEnabled()) {
      return this.remote.getMembers(actor, query, authHeader);
    }
    const timezone = await this.resolveTimezone(actor.tenantId);
    return this.memberService.getMembers(actor.tenantId, timezone, query);
  }

  async getAttendance(
    actor: AuthenticatedUser,
    query: DashboardRangeQueryDto,
    authHeader?: string,
  ) {
    this.accessPolicy.assertCanReadOperations(actor);
    if (this.remote.isEnabled()) {
      return this.remote.getAttendance(actor, query, authHeader);
    }
    const timezone = await this.resolveTimezone(actor.tenantId);
    return this.attendanceService.getAttendance(
      actor.tenantId,
      timezone,
      query,
    );
  }

  async getSubscriptions(
    actor: AuthenticatedUser,
    query: DashboardRangeQueryDto,
    authHeader?: string,
  ) {
    this.accessPolicy.assertCanReadFinance(actor);
    if (this.remote.isEnabled()) {
      return this.remote.getSubscriptions(actor, query, authHeader);
    }
    const timezone = await this.resolveTimezone(actor.tenantId);
    return this.subscriptionService.getSubscriptions(
      actor.tenantId,
      timezone,
      query,
    );
  }

  private async resolveTimezone(tenantId: string): Promise<string> {
    const key = dashboardCacheKey('timezone', tenantId);
    const cached = await this.redis.getJson<string>(key);
    if (cached) return cached;
    const timezone = await this.context.getTenantTimezone(tenantId);
    await this.redis.setJson(key, timezone, TENANT_TZ_TTL_SECONDS);
    return timezone;
  }
}
