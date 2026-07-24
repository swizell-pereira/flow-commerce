import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { Public } from '../../../common/decorators/public.decorator';
import { InternalApiKeyGuard } from '../../../common/guards/internal-api-key.guard';
import { AttendanceValidationService } from '../services/attendance-validation.service';

class EligibilityRequestDto {
  @IsUUID()
  tenantId!: string;

  @IsUUID()
  customerId!: string;
}

@ApiExcludeController()
@Controller('internal/attendance')
@Public()
@UseGuards(InternalApiKeyGuard)
export class AttendanceInternalController {
  constructor(private readonly validation: AttendanceValidationService) {}

  @Post('eligibility')
  async eligibility(@Body() body: EligibilityRequestDto) {
    const result = await this.validation.evaluateSubscriptionEligibility(
      body.tenantId,
      body.customerId,
    );

    if (!result.allowed) {
      return {
        data: {
          allowed: false as const,
          reason: result.reason,
          customer: {
            id: result.customer.id,
            status: result.customer.status,
            firstName: result.customer.firstName,
            lastName: result.customer.lastName,
            email: result.customer.email,
          },
          subscriptionId: result.subscriptionId,
        },
      };
    }

    const plan = result.subscription.membershipPlan;
    return {
      data: {
        allowed: true as const,
        customer: {
          id: result.customer.id,
          status: result.customer.status,
          firstName: result.customer.firstName,
          lastName: result.customer.lastName,
          email: result.customer.email,
        },
        subscription: {
          id: result.subscription.id,
          endDate: result.subscription.endDate.toISOString(),
          membershipPlanId: result.subscription.membershipPlanId,
          membershipPlan: {
            id: plan.id,
            status: plan.status,
            maxVisitsPerDay: plan.maxVisitsPerDay,
            maxActiveMembers: plan.maxActiveMembers,
            deletedAt: plan.deletedAt?.toISOString() ?? null,
          },
        },
      },
    };
  }
}
