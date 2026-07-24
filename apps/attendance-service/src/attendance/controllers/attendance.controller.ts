import {
  Body,
  Controller,
  Get,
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
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import { CurrentUser, Roles, UserRole } from '@flowcommerce/shared-auth';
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
  @ApiOperation({ summary: 'Check a customer into the gym' })
  @ApiResponse({ status: 201, type: AttendanceResponseDto })
  checkIn(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CheckInDto,
  ): Promise<AttendanceResponseDto> {
    return this.attendanceService.checkIn(user, dto);
  }

  @Post('check-out')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check out a customer who is currently inside' })
  checkOut(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CheckOutDto,
  ): Promise<AttendanceResponseDto> {
    return this.attendanceService.checkOut(user, dto);
  }

  @Get('today')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'Today snapshot' })
  today(@CurrentUser() user: AuthenticatedUser) {
    return this.attendanceService.today(user);
  }

  @Get()
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'List attendance' })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: AttendanceQueryDto,
  ) {
    return this.attendanceService.findMany(user, query);
  }

  @Get(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'Get attendance by id' })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AttendanceResponseDto> {
    return this.attendanceService.findOne(user, id);
  }
}
