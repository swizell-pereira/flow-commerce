import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SubscriptionClient } from './subscription.client';

describe('SubscriptionClient', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  function buildClient(config: Record<string, string | undefined>) {
    const configService = {
      get: (key: string) => config[key],
      getOrThrow: (key: string) => {
        const value = config[key];
        if (!value) throw new Error(`Missing config ${key}`);
        return value;
      },
    } as unknown as ConfigService;
    return new SubscriptionClient(configService);
  }

  it('prefers SUBSCRIPTION_SERVICE_URL over MONOLITH_API_URL', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: { hasLive: true } }),
    });
    global.fetch = fetchMock as never;

    const client = buildClient({
      SUBSCRIPTION_SERVICE_URL: 'http://subscription-service:3006',
      MONOLITH_API_URL: 'http://monolith:3000',
      INTERNAL_API_KEY: 'key',
    });

    const result = await client.hasLive('tenant-1', 'customer-1');

    expect(result).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        href: 'http://subscription-service:3006/api/v1/internal/subscriptions/has-live',
      }),
      expect.any(Object),
    );
  });

  it('falls back to MONOLITH_API_URL when SUBSCRIPTION_SERVICE_URL is unset', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: { hasLive: false } }),
    });
    global.fetch = fetchMock as never;

    const client = buildClient({
      MONOLITH_API_URL: 'http://monolith:3000',
      INTERNAL_API_KEY: 'key',
    });

    const result = await client.hasLive('tenant-1', 'customer-1');

    expect(result).toBe(false);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        href: 'http://monolith:3000/api/v1/internal/subscriptions/has-live',
      }),
      expect.any(Object),
    );
  });

  it('fails open (returns false) when neither URL is configured', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as never;

    const client = buildClient({ INTERNAL_API_KEY: 'key' });

    const result = await client.hasLive('tenant-1', 'customer-1');

    expect(result).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throws ServiceUnavailableException when upstream errors', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
      text: () => Promise.resolve('boom'),
    });
    global.fetch = fetchMock as never;

    const client = buildClient({
      SUBSCRIPTION_SERVICE_URL: 'http://subscription-service:3006',
      INTERNAL_API_KEY: 'key',
    });

    await expect(
      client.hasLive('tenant-1', 'customer-1'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
