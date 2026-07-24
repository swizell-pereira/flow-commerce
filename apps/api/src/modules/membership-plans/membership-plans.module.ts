import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { MembershipPlansController } from './controllers/membership-plans.controller';
import { MembershipPlanAccessPolicy } from './policies/membership-plan-access.policy';
import { MembershipPlanPricingService } from './services/membership-plan-pricing.service';
import { MembershipPlanSearchService } from './services/membership-plan-search.service';
import { MembershipPlansRemoteClient } from './services/membership-plans-remote.client';
import { MembershipPlanValidationService } from './services/membership-plan-validation.service';
import { MembershipPlansService } from './services/membership-plans.service';

@Module({
  imports: [PrismaModule],
  controllers: [MembershipPlansController],
  providers: [
    MembershipPlansService,
    MembershipPlansRemoteClient,
    MembershipPlanValidationService,
    MembershipPlanPricingService,
    MembershipPlanSearchService,
    MembershipPlanAccessPolicy,
  ],
  exports: [
    MembershipPlansService,
    MembershipPlanValidationService,
    MembershipPlanPricingService,
  ],
})
export class MembershipPlansModule {}
