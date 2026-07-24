import { bootstrapService } from '@flowcommerce/shared-utils';
import { AppModule } from './app.module';

void bootstrapService({
  module: AppModule,
  serviceName: 'notification-service',
  title: 'FlowCommerce Notification Service',
  description: 'Async notifications consumer + delivery log',
  defaultPort: 3002,
  bearerAuth: false,
});
