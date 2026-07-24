import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { CustomersController } from './customers.controller';
import { CustomerAccessPolicy } from './policies/customer-access.policy';
import { CustomerSearchService } from './services/customer-search.service';
import { CustomerValidationService } from './services/customer-validation.service';
import { CustomersRemoteClient } from './services/customers-remote.client';
import { CustomersService } from './services/customers.service';

@Module({
  imports: [PrismaModule, SubscriptionsModule],
  controllers: [CustomersController],
  providers: [
    CustomersService,
    CustomersRemoteClient,
    CustomerValidationService,
    CustomerSearchService,
    CustomerAccessPolicy,
  ],
  exports: [CustomersService, CustomerValidationService, CustomersRemoteClient],
})
export class CustomersModule {}
