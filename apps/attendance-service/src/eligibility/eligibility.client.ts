import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AccessDenialReason,
  SubscriptionEligibilityResult,
} from './eligibility.types';

@Injectable()
export class EligibilityClient {
  private readonly logger = new Logger(EligibilityClient.name);

  constructor(private readonly config: ConfigService) {}

  async evaluateSubscriptionAccess(
    tenantId: string,
    customerId: string,
  ): Promise<SubscriptionEligibilityResult> {
    const base = this.config.getOrThrow<string>('MONOLITH_API_URL');
    const apiKey = this.config.getOrThrow<string>('INTERNAL_API_KEY');
    const url = new URL(
      '/api/v1/internal/attendance/eligibility',
      base.endsWith('/') ? base : `${base}/`,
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
          errorCode: 'CUSTOMER_NOT_FOUND',
        });
      }

      if (!response.ok) {
        const body = await response.text();
        this.logger.error(
          `Eligibility call failed status=${response.status} body=${body}`,
        );
        throw new ServiceUnavailableException({
          message: 'Eligibility service unavailable',
          errorCode: 'ELIGIBILITY_UNAVAILABLE',
        });
      }

      const json = (await response.json()) as {
        data?: SubscriptionEligibilityResult;
      } & SubscriptionEligibilityResult;

      // Support both wrapped { data } and raw payload
      const payload = json.data ?? json;
      if (!payload.customer) {
        throw new ServiceUnavailableException({
          message: 'Invalid eligibility response',
          errorCode: 'ELIGIBILITY_UNAVAILABLE',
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
        `Eligibility error: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException({
        message: 'Eligibility service unavailable',
        errorCode: 'ELIGIBILITY_UNAVAILABLE',
      });
    }
  }

  /** Used only for typing exhaustiveness in callers */
  static isDenialReason(value: string): value is AccessDenialReason {
    return Object.values(AccessDenialReason).includes(
      value as AccessDenialReason,
    );
  }
}
