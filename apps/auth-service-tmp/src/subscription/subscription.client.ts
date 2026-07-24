import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '../common/constants/error-codes';
import { HasLiveSubscriptionResponse } from './subscription.types';

/**
 * Delete-guard client for the Customer aggregate's dependency on
 * subscription-service (`CUSTOMER_HAS_ACTIVE_SUBSCRIPTIONS`).
 *
 * Resolution order for the base URL:
 * 1. `SUBSCRIPTION_SERVICE_URL` (preferred) — calls subscription-service directly.
 * 2. `MONOLITH_API_URL` (fallback) — same path, in case the monolith ever
 *    proxies/exposes this internal contract itself. As of this writing the
 *    monolith does NOT expose `/api/v1/internal/subscriptions/has-live` on
 *    itself (it only checks its own `Subscription` table in-process), so this
 *    fallback is a forward-compatible no-op until that route exists — see
 *    README "Delete guard" section.
 *
 * If neither is configured, the check is skipped (fail-open) and a warning is
 * logged; deletes are allowed. Configure `SUBSCRIPTION_SERVICE_URL` in every
 * real environment to enforce the guard.
 */
@Injectable()
export class SubscriptionClient {
  private readonly logger = new Logger(SubscriptionClient.name);

  constructor(private readonly config: ConfigService) {}

  private resolveBaseUrl(): string | undefined {
    return (
      this.config.get<string>('SUBSCRIPTION_SERVICE_URL') ||
      this.config.get<string>('MONOLITH_API_URL')
    );
  }

  /** Blocks customer soft-delete while a live subscription exists. */
  async hasLive(tenantId: string, customerId: string): Promise<boolean> {
    const base = this.resolveBaseUrl();
    if (!base) {
      this.logger.warn(
        'SUBSCRIPTION_SERVICE_URL and MONOLITH_API_URL are both unset; ' +
          'skipping has-live check (fail-open) for customerId=' +
          customerId,
      );
      return false;
    }

    const apiKey = this.config.getOrThrow<string>('INTERNAL_API_KEY');
    const url = new URL(
      '/api/v1/internal/subscriptions/has-live',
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

      if (!response.ok) {
        const body = await response.text();
        this.logger.error(
          `has-live check failed status=${response.status} body=${body}`,
        );
        throw new ServiceUnavailableException({
          message: 'Subscription validation unavailable',
          errorCode: ErrorCode.CUSTOMER_VALIDATION_FAILED,
        });
      }

      const json = (await response.json()) as {
        data?: HasLiveSubscriptionResponse;
      };

      return json.data?.hasLive ?? false;
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        throw error;
      }
      this.logger.error(
        `has-live check error: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new ServiceUnavailableException({
        message: 'Subscription validation unavailable',
        errorCode: ErrorCode.CUSTOMER_VALIDATION_FAILED,
      });
    }
  }
}
