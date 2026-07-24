import { bootstrapService } from '@flowcommerce/shared-utils';
import { AppModule } from './app.module';

void bootstrapService({
  module: AppModule,
  serviceName: 'payment-service',
  title: 'FlowCommerce Payment Service',
  description: 'Payments, invoices, and financial events',
  defaultPort: 3005,
});
