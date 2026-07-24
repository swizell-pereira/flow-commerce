import { Module } from '@nestjs/common';
import { SubscriptionClient } from './subscription.client';

@Module({
  providers: [SubscriptionClient],
  exports: [SubscriptionClient],
})
export class SubscriptionModule {}
