import { Module } from '@nestjs/common';
import { EligibilityModule } from '../eligibility/eligibility.module';
import { MessagingModule } from '../messaging/messaging.module';
import { AttendanceController } from './controllers/attendance.controller';
import { CustomerAttendanceController } from './controllers/customer-attendance.controller';
import { AttendanceAccessPolicy } from './policies/attendance-access.policy';
import { AccessControlService } from './services/access-control.service';
import { AttendanceSearchService } from './services/attendance-search.service';
import { AttendanceService } from './services/attendance.service';
import { AttendanceValidationService } from './services/attendance-validation.service';

@Module({
  imports: [EligibilityModule, MessagingModule],
  controllers: [AttendanceController, CustomerAttendanceController],
  providers: [
    AttendanceService,
    AccessControlService,
    AttendanceValidationService,
    AttendanceSearchService,
    AttendanceAccessPolicy,
  ],
  exports: [AttendanceService],
})
export class AttendanceModule {}
