import { Controller, Get, Headers, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { DashboardRangeQueryDto } from '../dto/dashboard-range-query.dto';
import {
  DashboardAttendanceResponseDto,
  DashboardMembersResponseDto,
  DashboardOverviewResponseDto,
  DashboardRevenueResponseDto,
  DashboardSubscriptionsResponseDto,
} from '../dto/dashboard-response.dto';
import { DashboardService } from '../services/dashboard.service';

@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('overview')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({
    summary: 'Tenant operational overview KPIs (timezone-aware)',
  })
  @ApiResponse({ status: 200, type: DashboardOverviewResponseDto })
  getOverview(
    @CurrentUser() user: AuthenticatedUser,
    @Headers('authorization') authorization?: string,
  ) {
    return this.dashboardService.getOverview(user, authorization);
  }

  @Get('revenue')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({
    summary:
      'Revenue analytics with timeline, refunds, and payment method breakdown',
  })
  @ApiResponse({ status: 200, type: DashboardRevenueResponseDto })
  getRevenue(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: DashboardRangeQueryDto,
    @Headers('authorization') authorization?: string,
  ) {
    return this.dashboardService.getRevenue(user, query, authorization);
  }

  @Get('members')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({
    summary:
      'Member analytics: acquisition, churn, expiries, renewals, top plans',
  })
  @ApiResponse({ status: 200, type: DashboardMembersResponseDto })
  getMembers(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: DashboardRangeQueryDto,
    @Headers('authorization') authorization?: string,
  ) {
    return this.dashboardService.getMembers(user, query, authorization);
  }

  @Get('attendance')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({
    summary:
      'Attendance analytics: volumes, busiest day/hour, duration, denials',
  })
  @ApiResponse({ status: 200, type: DashboardAttendanceResponseDto })
  getAttendance(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: DashboardRangeQueryDto,
    @Headers('authorization') authorization?: string,
  ) {
    return this.dashboardService.getAttendance(user, query, authorization);
  }

  @Get('subscriptions')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({
    summary:
      'Subscription analytics: status counts, plan mix, renewal/cancellation rates',
  })
  @ApiResponse({ status: 200, type: DashboardSubscriptionsResponseDto })
  getSubscriptions(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: DashboardRangeQueryDto,
    @Headers('authorization') authorization?: string,
  ) {
    return this.dashboardService.getSubscriptions(user, query, authorization);
  }
}
