import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import { CurrentUser, Roles, UserRole } from '@flowcommerce/shared-auth';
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
  @ApiOperation({ summary: 'Tenant operational overview KPIs' })
  @ApiResponse({ status: 200, type: DashboardOverviewResponseDto })
  getOverview(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboardService.getOverview(user);
  }

  @Get('revenue')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Revenue analytics' })
  @ApiResponse({ status: 200, type: DashboardRevenueResponseDto })
  getRevenue(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: DashboardRangeQueryDto,
  ) {
    return this.dashboardService.getRevenue(user, query);
  }

  @Get('members')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'Member analytics' })
  @ApiResponse({ status: 200, type: DashboardMembersResponseDto })
  getMembers(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: DashboardRangeQueryDto,
  ) {
    return this.dashboardService.getMembers(user, query);
  }

  @Get('attendance')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'Attendance analytics' })
  @ApiResponse({ status: 200, type: DashboardAttendanceResponseDto })
  getAttendance(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: DashboardRangeQueryDto,
  ) {
    return this.dashboardService.getAttendance(user, query);
  }

  @Get('subscriptions')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Subscription analytics' })
  @ApiResponse({ status: 200, type: DashboardSubscriptionsResponseDto })
  getSubscriptions(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: DashboardRangeQueryDto,
  ) {
    return this.dashboardService.getSubscriptions(user, query);
  }
}
