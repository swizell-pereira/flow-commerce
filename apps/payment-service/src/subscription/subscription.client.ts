import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SubscriptionSnapshot } from './subscription.types';

@Injectable()
export class SubscriptionClient {
  private readonly logger = new Logger(SubscriptionClient.name);

  constructor(private readonly config: ConfigService) {}

  async getSubscriptionSnapshot(
    tenantId: string,
    subscriptionId: string,
  ): Promise<SubscriptionSnapshot> {
    const base = this.config.getOrThrow<string>('MONOLITH_API_URL');
    const apiKey = this.config.getOrThrow<string>('INTERNAL_API_KEY');
    const url = new URL(
      '/api/v1/internal/payments/subscription-snapshot',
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
        body: JSON.stringify({ tenantId, subscriptionId }),
      });

      if (response.status === 404) {
        throw new NotFoundException({
          message: 'Subscription not found',
          errorCode: 'SUBSCRIPTION_NOT_FOUND',
        });
      }

      if (!response.ok) {
        const body = await response.text();
        this.logger.error(
          `Subscription snapshot failed status=${response.status} body=${body}`,
        );
        throw new ServiceUnavailableException({
          message: 'Subscription service unavailable',
          errorCode: 'SUBSCRIPTION_UNAVAILABLE',
        });
      }

      const json = (await response.json()) as {
        data?: SubscriptionSnapshot;
      } & SubscriptionSnapshot;

      const payload = json.data ?? json;
      if (!payload.customer || !payload.id) {
        throw new ServiceUnavailableException({
          message: 'Invalid subscription snapshot response',
          errorCode: 'SUBSCRIPTION_UNAVAILABLE',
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
        `Subscription snapshot error: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException({
        message: 'Subscription service unavailable',
        errorCode: 'SUBSCRIPTION_UNAVAILABLE',
      });
    }
  }
}
