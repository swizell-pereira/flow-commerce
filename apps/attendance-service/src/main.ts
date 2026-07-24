import { bootstrapService } from '@flowcommerce/shared-utils';
import { AppModule } from './app.module';

void bootstrapService({
  module: AppModule,
  serviceName: 'attendance-service',
  title: 'FlowCommerce Attendance Service',
  description: 'Check-in / check-out + access audit',
  defaultPort: 3004,
});
