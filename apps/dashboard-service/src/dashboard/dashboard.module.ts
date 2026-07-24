import { Module } from '@nestjs/common';
import { DashboardController } from './controllers/dashboard.controller';
import { DashboardAccessPolicy } from './policies/dashboard-access.policy';
import { DashboardQueryService } from './services/dashboard-query.service';
import { DashboardService } from './services/dashboard.service';

@Module({
  controllers: [DashboardController],
  providers: [DashboardService, DashboardQueryService, DashboardAccessPolicy],
  exports: [DashboardService],
})
export class DashboardModule {}
