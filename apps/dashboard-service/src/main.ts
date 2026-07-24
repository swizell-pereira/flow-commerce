import { bootstrapService } from '@flowcommerce/shared-utils';
import { AppModule } from './app.module';

void bootstrapService({
  module: AppModule,
  serviceName: 'dashboard-service',
  title: 'FlowCommerce Dashboard Service',
  description: 'Analytics read models + event projectors',
  defaultPort: 3003,
});
