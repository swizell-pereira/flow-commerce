import { bootstrapService } from '@flowcommerce/shared-utils';
import { AppModule } from './app.module';

void bootstrapService({
  module: AppModule,
  serviceName: 'subscription-service',
  title: 'FlowCommerce Subscription Service',
  description: 'Membership plans, subscriptions, and lifecycle events',
  defaultPort: 3006,
});
