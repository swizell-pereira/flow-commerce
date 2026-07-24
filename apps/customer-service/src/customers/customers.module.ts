import { Module } from '@nestjs/common';
import { PrismaModule } from '../database/prisma.module';
import { SubscriptionModule } from '../subscription/subscription.module';
import { CustomersController } from './controllers/customers.controller';
import { CustomersInternalController } from './controllers/customers-internal.controller';
import { CustomerAccessPolicy } from './policies/customer-access.policy';
import { CustomerSearchService } from './services/customer-search.service';
import { CustomerValidationService } from './services/customer-validation.service';
import { CustomersService } from './services/customers.service';

@Module({
  imports: [PrismaModule, SubscriptionModule],
  controllers: [CustomersController, CustomersInternalController],
  providers: [
    CustomersService,
    CustomerValidationService,
    CustomerSearchService,
    CustomerAccessPolicy,
  ],
  exports: [CustomersService, CustomerValidationService],
})
export class CustomersModule {}
