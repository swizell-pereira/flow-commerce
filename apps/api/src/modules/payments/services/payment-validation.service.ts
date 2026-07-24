import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Payment,
  PaymentStatus,
  Prisma,
  Subscription,
  SubscriptionStatus,
} from '@prisma/client';
import { ErrorCode } from '../../../common/constants/error-codes';
import { notDeleted } from '../../../common/utils/prisma-query.util';
import { PrismaService } from '../../../database/prisma.service';
import { PAYMENT_TRANSITIONS } from '../constants/payment.constants';

type DbClient = Prisma.TransactionClient | PrismaService;

@Injectable()
export class PaymentValidationService {
  constructor(private readonly prisma: PrismaService) {}

  async getPaymentOrThrow(
    tenantId: string,
    paymentId: string,
    db: DbClient = this.prisma,
  ): Promise<Payment & { invoice: { id: string } | null }> {
    const payment = await db.payment.findFirst({
      where: { id: paymentId, tenantId },
      include: { invoice: { select: { id: true } } },
    });

    if (!payment) {
      throw new NotFoundException({
        message: 'Payment not found',
        errorCode: ErrorCode.PAYMENT_NOT_FOUND,
      });
    }

    return payment;
  }

  async getSubscriptionOrThrow(
    tenantId: string,
    subscriptionId: string,
    db: DbClient = this.prisma,
  ): Promise<Subscription> {
    const subscription = await db.subscription.findFirst({
      where: { id: subscriptionId, tenantId, ...notDeleted() },
    });

    if (!subscription) {
      throw new NotFoundException({
        message: 'Subscription not found',
        errorCode: ErrorCode.SUBSCRIPTION_NOT_FOUND,
      });
    }

    return subscription;
  }

  assertTransition(from: PaymentStatus, to: PaymentStatus): void {
    const allowed = PAYMENT_TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) {
      throw new BadRequestException({
        message: `Invalid payment status transition from ${from} to ${to}`,
        errorCode: ErrorCode.PAYMENT_INVALID_TRANSITION,
      });
    }
  }

  assertPayableSubscription(subscription: Subscription): void {
    if (subscription.status === SubscriptionStatus.CANCELLED) {
      throw new BadRequestException({
        message: 'Cannot record payment against a CANCELLED subscription',
        errorCode: ErrorCode.SUBSCRIPTION_CANCELLED,
      });
    }
  }

  /**
   * Expected total = subscription.amountPaid - discount.
   * Never recomputes from live MembershipPlan prices.
   */
  assertAmountMatchesSnapshot(
    subscription: Subscription,
    totalAmount: Prisma.Decimal,
    discountAmount: Prisma.Decimal,
  ): void {
    if (discountAmount.lt(0)) {
      throw new BadRequestException({
        message: 'Discount amount must be >= 0',
        errorCode: ErrorCode.PAYMENT_DISCOUNT_INVALID,
      });
    }

    const expected = new Prisma.Decimal(subscription.amountPaid.toString()).sub(
      discountAmount,
    );

    if (expected.lt(0)) {
      throw new BadRequestException({
        message: 'Discount cannot exceed subscription amountPaid',
        errorCode: ErrorCode.PAYMENT_DISCOUNT_INVALID,
      });
    }

    if (!totalAmount.equals(expected)) {
      throw new BadRequestException({
        message: `Payment totalAmount must equal subscription snapshot amountPaid minus discount (expected ${expected.toString()})`,
        errorCode: ErrorCode.PAYMENT_AMOUNT_MISMATCH,
      });
    }
  }

  async assertTransactionReferenceAvailable(
    tenantId: string,
    transactionReference: string | null | undefined,
    db: DbClient = this.prisma,
  ): Promise<void> {
    if (!transactionReference) {
      return;
    }

    const existing = await db.payment.findFirst({
      where: { tenantId, transactionReference },
      select: { id: true },
    });

    if (existing) {
      throw new BadRequestException({
        message: 'Duplicate transaction reference for this tenant',
        errorCode: ErrorCode.PAYMENT_DUPLICATE_REFERENCE,
      });
    }
  }
}
