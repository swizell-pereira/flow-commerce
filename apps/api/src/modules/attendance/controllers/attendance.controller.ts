import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type { ResponsePayload } from '../../../common/interfaces/api-response.interface';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { AttendanceQueryDto } from '../dto/attendance-query.dto';
import { AttendanceResponseDto } from '../dto/attendance-response.dto';
import { CheckInDto, CheckOutDto } from '../dto/check-in.dto';
import { AttendanceService } from '../services/attendance.service';

@ApiTags('Attendance')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Post('check-in')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Check a customer into the gym (records ALLOWED or DENIED audit)',
  })
  @ApiResponse({ status: 201, type: AttendanceResponseDto })
  @ApiResponse({ status: 400, description: 'Access denied (audit recorded)' })
  checkIn(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CheckInDto,
    @Headers('authorization') authorization?: string,
  ): Promise<AttendanceResponseDto> {
    return this.attendanceService.checkIn(user, dto, authorization);
  }

  @Post('check-out')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check out a customer who is currently inside' })
  checkOut(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CheckOutDto,
    @Headers('authorization') authorization?: string,
  ): Promise<AttendanceResponseDto> {
    return this.attendanceService.checkOut(user, dto, authorization);
  }

  @Get('today')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({
    summary: 'Today snapshot: currently inside, visits, and denials',
  })
  today(
    @CurrentUser() user: AuthenticatedUser,
    @Headers('authorization') authorization?: string,
  ) {
    return this.attendanceService.today(user, authorization);
  }

  @Get()
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'List attendance with filters and pagination' })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: AttendanceQueryDto,
    @Headers('authorization') authorization?: string,
  ): Promise<ResponsePayload<AttendanceResponseDto[]>> {
    return this.attendanceService.findMany(user, query, authorization);
  }

  @Get(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'Get an attendance record by id' })
  @ApiResponse({ status: 200, type: AttendanceResponseDto })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') authorization?: string,
  ): Promise<AttendanceResponseDto> {
    return this.attendanceService.findOne(user, id, authorization);
  }
}
