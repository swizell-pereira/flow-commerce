import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { SharedAuthModule } from '@flowcommerce/shared-auth';
import {
  MetricsModule,
  RequestIdMiddleware,
} from '@flowcommerce/shared-utils';
import { GatewayJwtAuthGuard } from './auth/gateway-jwt-auth.guard';
import { validateEnv } from './config/env.validation';
import { DocsModule } from './docs/docs.module';
import { HealthModule } from './health/health.module';
import { ProxyModule } from './proxy/proxy.module';
import { RateLimitModule } from './rate-limit/rate-limit.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: config.get<number>('RATE_LIMIT_TTL_MS', 60_000),
          limit: config.get<number>('RATE_LIMIT_LIMIT', 120),
        },
      ],
    }),
    MetricsModule.forRoot('flow-commerce-api-gateway'),
    SharedAuthModule,
    RateLimitModule,
    HealthModule,
    DocsModule,
    ProxyModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: GatewayJwtAuthGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
