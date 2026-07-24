import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import { CurrentUser, Roles, UserRole } from '@flowcommerce/shared-auth';
import { AttendanceQueryDto } from '../dto/attendance-query.dto';
import { AttendanceService } from '../services/attendance.service';

@ApiTags('Attendance')
@ApiBearerAuth()
@Controller('customers')
export class CustomerAttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get(':id/attendance')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'List attendance history for a customer' })
  findForCustomer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: AttendanceQueryDto,
  ) {
    return this.attendanceService.findForCustomer(user, id, query);
  }
}
