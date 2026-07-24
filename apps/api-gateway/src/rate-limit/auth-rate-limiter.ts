import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '@flowcommerce/shared-types';

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Stricter in-memory rate limit for credential endpoints (defense in depth).
 * Replace with Redis-backed limiter when gateway is multi-instance.
 */
@Injectable()
export class AuthRateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(private readonly config: ConfigService) {}

  assertAllowed(key: string): void {
    const ttl = this.config.get<number>('RATE_LIMIT_TTL_MS', 60_000);
    const limit = this.config.get<number>('AUTH_RATE_LIMIT_LIMIT', 20);
    const now = Date.now();
    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + ttl };
      this.buckets.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > limit) {
      throw new HttpException(
        {
          message: 'Too many authentication attempts',
          errorCode: ErrorCode.FORBIDDEN,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
