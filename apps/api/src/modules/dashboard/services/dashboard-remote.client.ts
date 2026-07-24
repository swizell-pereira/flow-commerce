import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { DashboardRangeQueryDto } from '../dto/dashboard-range-query.dto';

/**
 * Strangler proxy to dashboard-service when DASHBOARD_SERVICE_URL is set.
 */
@Injectable()
export class DashboardRemoteClient {
  private readonly logger = new Logger(DashboardRemoteClient.name);

  constructor(private readonly config: ConfigService) {}

  isEnabled(): boolean {
    return Boolean(this.config.get<string>('DASHBOARD_SERVICE_URL'));
  }

  async getOverview(actor: AuthenticatedUser, authHeader?: string) {
    return this.forward('overview', actor, authHeader);
  }

  async getRevenue(
    actor: AuthenticatedUser,
    query: DashboardRangeQueryDto,
    authHeader?: string,
  ) {
    return this.forward('revenue', actor, authHeader, query);
  }

  async getMembers(
    actor: AuthenticatedUser,
    query: DashboardRangeQueryDto,
    authHeader?: string,
  ) {
    return this.forward('members', actor, authHeader, query);
  }

  async getAttendance(
    actor: AuthenticatedUser,
    query: DashboardRangeQueryDto,
    authHeader?: string,
  ) {
    return this.forward('attendance', actor, authHeader, query);
  }

  async getSubscriptions(
    actor: AuthenticatedUser,
    query: DashboardRangeQueryDto,
    authHeader?: string,
  ) {
    return this.forward('subscriptions', actor, authHeader, query);
  }

  private async forward(
    path: string,
    _actor: AuthenticatedUser,
    authHeader?: string,
    query?: DashboardRangeQueryDto,
  ): Promise<unknown> {
    const base = this.config.getOrThrow<string>('DASHBOARD_SERVICE_URL');
    const url = new URL(`/api/v1/dashboard/${path}`, base);
    if (query?.preset) url.searchParams.set('preset', query.preset);
    if (query?.from) url.searchParams.set('from', query.from);
    if (query?.to) url.searchParams.set('to', query.to);

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          ...(authHeader ? { Authorization: authHeader } : {}),
        },
      });

      if (!response.ok) {
        const body = await response.text();
        this.logger.error(
          `Dashboard proxy failed path=${path} status=${response.status} body=${body}`,
        );
        throw new ServiceUnavailableException({
          message: 'Dashboard service unavailable',
          errorCode: 'DASHBOARD_UNAVAILABLE',
        });
      }

      return response.json();
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      this.logger.error(
        `Dashboard proxy error path=${path}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException({
        message: 'Dashboard service unavailable',
        errorCode: 'DASHBOARD_UNAVAILABLE',
      });
    }
  }
}
