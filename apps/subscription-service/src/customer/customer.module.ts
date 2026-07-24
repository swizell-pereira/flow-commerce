import { Module } from '@nestjs/common';
import { CustomerClient } from './customer.client';

@Module({
  providers: [CustomerClient],
  exports: [CustomerClient],
})
export class CustomerModule {}
