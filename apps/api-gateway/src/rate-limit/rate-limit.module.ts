import { Module } from '@nestjs/common';
import { AuthRateLimiter } from './auth-rate-limiter';

@Module({
  providers: [AuthRateLimiter],
  exports: [AuthRateLimiter],
})
export class RateLimitModule {}
