import { Module } from '@nestjs/common';
import { TenantsModule } from '../tenants/tenants.module';
import { UsersModule } from '../users/users.module';
import { InternalController } from './internal.controller';

@Module({
  imports: [UsersModule, TenantsModule],
  controllers: [InternalController],
})
export class InternalModule {}
