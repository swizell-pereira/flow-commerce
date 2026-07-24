import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '../common/constants/error-codes';
import { CustomerSnapshot } from './customer.types';

/**
 * Customer identity from customer-service (preferred) or monolith fallback.
 */
@Injectable()
export class CustomerClient {
  private readonly logger = new Logger(CustomerClient.name);

  constructor(private readonly config: ConfigService) {}

  async getCustomerSnapshot(
    tenantId: string,
    customerId: string,
  ): Promise<CustomerSnapshot> {
    const apiKey = this.config.getOrThrow<string>('INTERNAL_API_KEY');
    const customerBase = this.config.get<string>('CUSTOMER_SERVICE_URL');
    const monolithBase = this.config.getOrThrow<string>('MONOLITH_API_URL');

    const url = customerBase
      ? new URL(
          '/api/v1/internal/customers/snapshot',
          customerBase.endsWith('/') ? customerBase : `${customerBase}/`,
        )
      : new URL(
          '/api/v1/internal/subscriptions/customer-snapshot',
          monolithBase.endsWith('/') ? monolithBase : `${monolithBase}/`,
        );

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'x-internal-api-key': apiKey,
        },
        body: JSON.stringify({ tenantId, customerId }),
      });

      if (response.status === 404) {
        throw new NotFoundException({
          message: 'Customer not found',
          errorCode: ErrorCode.CUSTOMER_NOT_FOUND,
        });
      }

      if (!response.ok) {
        const body = await response.text();
        this.logger.error(
          `Customer snapshot failed status=${response.status} body=${body}`,
        );
        throw new ServiceUnavailableException({
          message: 'Customer validation unavailable',
          errorCode: ErrorCode.CUSTOMER_VALIDATION_FAILED,
        });
      }

      const json = (await response.json()) as {
        data?: CustomerSnapshot;
      } & Partial<CustomerSnapshot>;

      const payload = json.data ?? (json as CustomerSnapshot);
      if (!payload?.id || !payload.status) {
        throw new ServiceUnavailableException({
          message: 'Invalid customer snapshot response',
          errorCode: ErrorCode.CUSTOMER_VALIDATION_FAILED,
        });
      }
      return payload;
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof ServiceUnavailableException
      ) {
        throw error;
      }
      this.logger.error(
        `Customer snapshot error: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new ServiceUnavailableException({
        message: 'Customer validation unavailable',
        errorCode: ErrorCode.CUSTOMER_VALIDATION_FAILED,
      });
    }
  }
}
