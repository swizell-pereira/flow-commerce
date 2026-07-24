import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { AuthRemoteClient } from '../auth/auth-remote.client';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [PrismaModule],
  providers: [UsersService, AuthRemoteClient],
  controllers: [UsersController],
  exports: [UsersService],
})
export class UsersModule {}
