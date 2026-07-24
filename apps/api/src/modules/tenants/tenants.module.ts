import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { AuthRemoteClient } from '../auth/auth-remote.client';
import { TenantsController } from './tenants.controller';
import { TenantsService } from './tenants.service';

@Module({
  imports: [PrismaModule],
  controllers: [TenantsController],
  providers: [TenantsService, AuthRemoteClient],
  exports: [TenantsService],
})
export class TenantsModule {}
