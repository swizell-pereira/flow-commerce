import { bootstrapService } from '@flowcommerce/shared-utils';
import { AppModule } from './app.module';

void bootstrapService({
  module: AppModule,
  serviceName: 'auth-service',
  title: 'FlowCommerce Auth Service',
  description: 'Authentication, users, and tenants (identity BC)',
  defaultPort: 3008,
});
