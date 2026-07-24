import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { DashboardController } from './controllers/dashboard.controller';
import { DashboardAccessPolicy } from './policies/dashboard-access.policy';
import { AttendanceAnalyticsService } from './services/attendance-analytics.service';
import { DashboardContextService } from './services/dashboard-context.service';
import { DashboardOverviewService } from './services/dashboard-overview.service';
import { DashboardRemoteClient } from './services/dashboard-remote.client';
import { DashboardService } from './services/dashboard.service';
import { MemberAnalyticsService } from './services/member-analytics.service';
import { RevenueAnalyticsService } from './services/revenue-analytics.service';
import { SubscriptionAnalyticsService } from './services/subscription-analytics.service';

@Module({
  imports: [PrismaModule],
  controllers: [DashboardController],
  providers: [
    DashboardService,
    DashboardRemoteClient,
    DashboardContextService,
    DashboardOverviewService,
    RevenueAnalyticsService,
    MemberAnalyticsService,
    AttendanceAnalyticsService,
    SubscriptionAnalyticsService,
    DashboardAccessPolicy,
  ],
  exports: [DashboardService],
})
export class DashboardModule {}
