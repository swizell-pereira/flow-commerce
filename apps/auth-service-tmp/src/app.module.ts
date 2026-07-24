import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard, RolesGuard } from '@flowcommerce/shared-auth';
import { MetricsModule, RequestIdMiddleware } from '@flowcommerce/shared-utils';
import { AuthModule } from './auth/auth.module';
import { validateEnv } from './config/env.validation';
import { CustomersModule } from './customers/customers.module';
import { PrismaModule } from './database/prisma.module';
import { HealthModule } from './health/health.module';
import { MessagingModule } from './messaging/messaging.module';
import { SubscriptionModule } from './subscription/subscription.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    MetricsModule.forRoot('flow-commerce-customer-service'),
    PrismaModule,
    AuthModule,
    MessagingModule,
    SubscriptionModule,
    CustomersModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
