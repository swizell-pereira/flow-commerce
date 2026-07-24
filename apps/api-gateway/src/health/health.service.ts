import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  assertReadyOrThrow,
  createLiveness,
} from '@flowcommerce/shared-utils';

@Injectable()
export class HealthService {
  constructor(private readonly config: ConfigService) {}

  getLiveness() {
    return createLiveness('api-gateway');
  }

  async getReadiness() {
    const monolith = await this.ping(
      this.config.getOrThrow<string>('MONOLITH_API_URL'),
    );

    const checks: Record<string, { status: 'ok' | 'error'; message?: string }> =
      {
        monolith,
      };

    const optional: Array<[string, string | undefined]> = [
      ['auth', this.config.get<string>('AUTH_SERVICE_URL')],
      ['customer', this.config.get<string>('CUSTOMER_SERVICE_URL')],
      ['subscription', this.config.get<string>('SUBSCRIPTION_SERVICE_URL')],
      ['payment', this.config.get<string>('PAYMENT_SERVICE_URL')],
      ['attendance', this.config.get<string>('ATTENDANCE_SERVICE_URL')],
      ['dashboard', this.config.get<string>('DASHBOARD_SERVICE_URL')],
    ];

    for (const [name, url] of optional) {
      if (!url) continue;
      checks[name] = await this.ping(url);
    }

    const status = Object.values(checks).some((c) => c.status === 'error')
      ? 'error'
      : 'ok';

    return {
      status,
      service: 'api-gateway',
      timestamp: new Date().toISOString(),
      checks,
    };
  }

  assertReady() {
    return this.getReadiness().then(assertReadyOrThrow);
  }

  private async ping(
    baseUrl: string,
  ): Promise<{ status: 'ok' | 'error'; message?: string }> {
    try {
      const url = new URL('/health', baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) {
        return { status: 'error', message: `http_${res.status}` };
      }
      return { status: 'ok' };
    } catch (error) {
      return {
        status: 'error',
        message: error instanceof Error ? error.message : 'unreachable',
      };
    }
  }
}
