import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { AttendanceInternalController } from './controllers/attendance-internal.controller';
import { AttendanceController } from './controllers/attendance.controller';
import { CustomerAttendanceController } from './controllers/customer-attendance.controller';
import { InternalApiKeyGuard } from '../../common/guards/internal-api-key.guard';
import { CustomersRemoteClient } from '../customers/services/customers-remote.client';
import { AttendanceAccessPolicy } from './policies/attendance-access.policy';
import { AccessControlService } from './services/access-control.service';
import { AttendanceRemoteClient } from './services/attendance-remote.client';
import { AttendanceSearchService } from './services/attendance-search.service';
import { AttendanceService } from './services/attendance.service';
import { AttendanceValidationService } from './services/attendance-validation.service';

@Module({
  imports: [PrismaModule, SubscriptionsModule],
  controllers: [
    AttendanceController,
    CustomerAttendanceController,
    AttendanceInternalController,
  ],
  providers: [
    AttendanceService,
    AttendanceRemoteClient,
    AccessControlService,
    AttendanceValidationService,
    AttendanceSearchService,
    AttendanceAccessPolicy,
    InternalApiKeyGuard,
    CustomersRemoteClient,
  ],
  exports: [AttendanceService, AttendanceValidationService],
})
export class AttendanceModule {}
