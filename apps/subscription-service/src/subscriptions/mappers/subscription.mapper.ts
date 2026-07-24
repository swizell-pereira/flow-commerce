import { Subscription } from '@prisma/client';
import { decimalToString } from '../../common/utils/decimal.util';
import { SubscriptionResponseDto } from '../dto/subscription-response.dto';

type SafeSubscription = Omit<
  Subscription,
  'createdBy' | 'updatedBy' | 'deletedAt'
>;

export function toSubscriptionResponseDto(
  subscription: SafeSubscription,
): SubscriptionResponseDto {
  return {
    id: subscription.id,
    tenantId: subscription.tenantId,
    customerId: subscription.customerId,
    membershipPlanId: subscription.membershipPlanId,
    customerFirstName: subscription.customerFirstName,
    customerLastName: subscription.customerLastName,
    customerEmail: subscription.customerEmail,
    status: subscription.status,
    startDate: subscription.startDate,
    endDate: subscription.endDate,
    nextBillingDate: subscription.nextBillingDate,
    planPrice: decimalToString(subscription.planPrice),
    joiningFee: decimalToString(subscription.joiningFee),
    taxPercentage: decimalToString(subscription.taxPercentage),
    amountPaid: decimalToString(subscription.amountPaid),
    currency: subscription.currency,
    autoRenew: subscription.autoRenew,
    freezeStartDate: subscription.freezeStartDate,
    freezeEndDate: subscription.freezeEndDate,
    freezeDaysUsedYear: subscription.freezeDaysUsedYear,
    freezeUsageYear: subscription.freezeUsageYear,
    cancelledAt: subscription.cancelledAt,
    cancellationReason: subscription.cancellationReason,
    createdAt: subscription.createdAt,
    updatedAt: subscription.updatedAt,
  };
}
