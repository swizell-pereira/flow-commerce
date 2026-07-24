import {
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type { ResponsePayload } from '../../../common/interfaces/api-response.interface';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { AttendanceQueryDto } from '../dto/attendance-query.dto';
import { AttendanceResponseDto } from '../dto/attendance-response.dto';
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
    @Headers('authorization') authorization?: string,
  ): Promise<ResponsePayload<AttendanceResponseDto[]>> {
    return this.attendanceService.findForCustomer(
      user,
      id,
      query,
      authorization,
    );
  }
}
