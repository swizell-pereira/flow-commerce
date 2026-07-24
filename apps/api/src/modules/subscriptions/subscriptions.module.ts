import { Module } from '@nestjs/common';
import { InternalApiKeyGuard } from '../../common/guards/internal-api-key.guard';
import { PrismaModule } from '../../database/prisma.module';
import { CustomersRemoteClient } from '../customers/services/customers-remote.client';
import { SubscriptionsInternalController } from './controllers/subscriptions-internal.controller';
import { SubscriptionsController } from './controllers/subscriptions.controller';
import { PaymentSucceededListener } from './listeners/payment-succeeded.listener';
import { PaymentSucceededRabbitConsumer } from './listeners/payment-succeeded.rabbitmq.consumer';
import { SubscriptionAccessPolicy } from './policies/subscription-access.policy';
import { SubscriptionLifecycleService } from './services/subscription-lifecycle.service';
import { SubscriptionPricingService } from './services/subscription-pricing.service';
import { SubscriptionSearchService } from './services/subscription-search.service';
import { SubscriptionsRemoteClient } from './services/subscriptions-remote.client';
import { SubscriptionsService } from './services/subscriptions.service';
import { SubscriptionValidationService } from './services/subscription-validation.service';

@Module({
  imports: [PrismaModule],
  controllers: [SubscriptionsController, SubscriptionsInternalController],
  providers: [
    SubscriptionsService,
    SubscriptionsRemoteClient,
    CustomersRemoteClient,
    SubscriptionLifecycleService,
    SubscriptionValidationService,
    SubscriptionPricingService,
    SubscriptionSearchService,
    SubscriptionAccessPolicy,
    PaymentSucceededListener,
    PaymentSucceededRabbitConsumer,
    InternalApiKeyGuard,
  ],
  exports: [
    SubscriptionsService,
    SubscriptionLifecycleService,
    SubscriptionValidationService,
    SubscriptionsRemoteClient,
  ],
})
export class SubscriptionsModule {}
