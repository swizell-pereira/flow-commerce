import {
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '../../../common/constants/error-codes';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { CreateCustomerDto } from '../dto/create-customer.dto';
import { CustomerQueryDto } from '../dto/customer-query.dto';
import { UpdateCustomerDto } from '../dto/update-customer.dto';

export interface CustomerSnapshotResponse {
  id: string;
  status: string;
  firstName: string;
  lastName: string;
  email: string;
}

/**
 * Strangler client for customer-service (port 3007).
 * Public REST forwards caller JWT; internal snapshot uses INTERNAL_API_KEY.
 */
@Injectable()
export class CustomersRemoteClient {
  private readonly logger = new Logger(CustomersRemoteClient.name);

  constructor(private readonly config: ConfigService) {}

  isEnabled(): boolean {
    return Boolean(this.config.get<string>('CUSTOMER_SERVICE_URL'));
  }

  findMany(
    _actor: AuthenticatedUser,
    query: CustomerQueryDto,
    authHeader?: string,
  ) {
    return this.forward(
      'GET',
      `/api/v1/customers${this.toQuery(query)}`,
      authHeader,
    );
  }

  findOne(_actor: AuthenticatedUser, id: string, authHeader?: string) {
    return this.forward('GET', `/api/v1/customers/${id}`, authHeader);
  }

  create(
    _actor: AuthenticatedUser,
    dto: CreateCustomerDto,
    authHeader?: string,
  ) {
    return this.forward('POST', '/api/v1/customers', authHeader, dto);
  }

  update(
    _actor: AuthenticatedUser,
    id: string,
    dto: UpdateCustomerDto,
    authHeader?: string,
  ) {
    return this.forward('PATCH', `/api/v1/customers/${id}`, authHeader, dto);
  }

  softDelete(_actor: AuthenticatedUser, id: string, authHeader?: string) {
    return this.forward('DELETE', `/api/v1/customers/${id}`, authHeader);
  }

  async snapshot(
    tenantId: string,
    customerId: string,
  ): Promise<CustomerSnapshotResponse> {
    const json = await this.forwardInternal(
      '/api/v1/internal/customers/snapshot',
      { tenantId, customerId },
    );
    return (json as { data: CustomerSnapshotResponse }).data;
  }

  private toQuery(query: CustomerQueryDto): string {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    if (query.pageSize) params.set('pageSize', String(query.pageSize));
    if (query.sortBy) params.set('sortBy', query.sortBy);
    if (query.sortOrder) params.set('sortOrder', query.sortOrder);
    if (query.search) params.set('search', query.search);
    if (query.status) params.set('status', query.status);
    const qs = params.toString();
    return qs ? `?${qs}` : '';
  }

  private async forward(
    method: string,
    path: string,
    authHeader?: string,
    body?: unknown,
  ): Promise<unknown> {
    const base = this.config.getOrThrow<string>('CUSTOMER_SERVICE_URL');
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
          (json as object) ?? { message: 'Customer upstream error' },
          response.status,
        );
      }

      return json;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(
        `Customer proxy error path=${path}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new ServiceUnavailableException({
        message: 'Customer service unavailable',
        errorCode: 'CUSTOMER_UNAVAILABLE',
      });
    }
  }

  private async forwardInternal(
    path: string,
    body: Record<string, string>,
  ): Promise<unknown> {
    const base = this.config.getOrThrow<string>('CUSTOMER_SERVICE_URL');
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

      if (response.status === 404) {
        throw new NotFoundException({
          message: 'Customer not found',
          errorCode: ErrorCode.CUSTOMER_NOT_FOUND,
        });
      }

      if (!response.ok) {
        throw new HttpException(
          (json as object) ?? { message: 'Customer internal error' },
          response.status,
        );
      }

      return json;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(
        `Customer internal error path=${path}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new ServiceUnavailableException({
        message: 'Customer service unavailable',
        errorCode: 'CUSTOMER_UNAVAILABLE',
      });
    }
  }
}
