import {
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { AttendanceQueryDto } from '../dto/attendance-query.dto';
import { CheckInDto, CheckOutDto } from '../dto/check-in.dto';

@Injectable()
export class AttendanceRemoteClient {
  private readonly logger = new Logger(AttendanceRemoteClient.name);

  constructor(private readonly config: ConfigService) {}

  isEnabled(): boolean {
    return Boolean(this.config.get<string>('ATTENDANCE_SERVICE_URL'));
  }

  checkIn(_actor: AuthenticatedUser, dto: CheckInDto, authHeader?: string) {
    return this.forward('POST', '/api/v1/attendance/check-in', authHeader, dto);
  }

  checkOut(_actor: AuthenticatedUser, dto: CheckOutDto, authHeader?: string) {
    return this.forward(
      'POST',
      '/api/v1/attendance/check-out',
      authHeader,
      dto,
    );
  }

  findMany(
    _actor: AuthenticatedUser,
    query: AttendanceQueryDto,
    authHeader?: string,
  ) {
    return this.forward(
      'GET',
      `/api/v1/attendance${this.toQuery(query)}`,
      authHeader,
    );
  }

  findOne(_actor: AuthenticatedUser, id: string, authHeader?: string) {
    return this.forward('GET', `/api/v1/attendance/${id}`, authHeader);
  }

  findForCustomer(
    _actor: AuthenticatedUser,
    customerId: string,
    query: AttendanceQueryDto,
    authHeader?: string,
  ) {
    return this.forward(
      'GET',
      `/api/v1/customers/${customerId}/attendance${this.toQuery(query)}`,
      authHeader,
    );
  }

  today(_actor: AuthenticatedUser, authHeader?: string) {
    return this.forward('GET', '/api/v1/attendance/today', authHeader);
  }

  private toQuery(query: AttendanceQueryDto): string {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    if (query.pageSize) params.set('pageSize', String(query.pageSize));
    if (query.sortBy) params.set('sortBy', query.sortBy);
    if (query.sortOrder) params.set('sortOrder', query.sortOrder);
    if (query.search) params.set('search', query.search);
    if (query.customerId) params.set('customerId', query.customerId);
    if (query.accessStatus) params.set('accessStatus', query.accessStatus);
    if (query.from) params.set('from', query.from);
    if (query.to) params.set('to', query.to);
    if (query.today != null) params.set('today', String(query.today));
    if (query.currentlyInside != null) {
      params.set('currentlyInside', String(query.currentlyInside));
    }
    if (query.deniedOnly != null) {
      params.set('deniedOnly', String(query.deniedOnly));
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
    const base = this.config.getOrThrow<string>('ATTENDANCE_SERVICE_URL');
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
          (json as object) ?? { message: 'Attendance upstream error' },
          response.status,
        );
      }

      return json;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(
        `Attendance proxy error path=${path}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new ServiceUnavailableException({
        message: 'Attendance service unavailable',
        errorCode: 'ATTENDANCE_UNAVAILABLE',
      });
    }
  }
}
