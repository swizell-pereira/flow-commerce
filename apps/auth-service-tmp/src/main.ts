import { bootstrapService } from '@flowcommerce/shared-utils';
import { AppModule } from './app.module';

void bootstrapService({
  module: AppModule,
  serviceName: 'customer-service',
  title: 'FlowCommerce Customer Service',
  description: 'Customer CRM aggregate: CRUD, search, soft-delete',
  defaultPort: 3007,
});
