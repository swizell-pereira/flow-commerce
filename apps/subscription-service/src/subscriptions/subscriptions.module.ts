import { Module } from '@nestjs/common';
import { CustomerModule } from '../customer/customer.module';
import { PrismaModule } from '../database/prisma.module';
import { SubscriptionsController } from './controllers/subscriptions.controller';
import { SubscriptionsInternalController } from './controllers/subscriptions-internal.controller';
import { PaymentSucceededListener } from './listeners/payment-succeeded.listener';
import { PaymentSucceededRabbitConsumer } from './listeners/payment-succeeded.rabbitmq.consumer';
import { SubscriptionAccessPolicy } from './policies/subscription-access.policy';
import { SubscriptionLifecycleService } from './services/subscription-lifecycle.service';
import { SubscriptionPricingService } from './services/subscription-pricing.service';
import { SubscriptionSearchService } from './services/subscription-search.service';
import { SubscriptionValidationService } from './services/subscription-validation.service';
import { SubscriptionsService } from './services/subscriptions.service';

@Module({
  imports: [PrismaModule, CustomerModule],
  controllers: [SubscriptionsController, SubscriptionsInternalController],
  providers: [
    SubscriptionsService,
    SubscriptionLifecycleService,
    SubscriptionValidationService,
    SubscriptionPricingService,
    SubscriptionSearchService,
    SubscriptionAccessPolicy,
    PaymentSucceededListener,
    PaymentSucceededRabbitConsumer,
  ],
  exports: [
    SubscriptionsService,
    SubscriptionLifecycleService,
    SubscriptionValidationService,
  ],
})
export class SubscriptionsModule {}
