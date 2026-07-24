import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  FinancialEventType,
  PaymentPurpose,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { ErrorCode } from '../../../common/constants/error-codes';
import { DomainEventBus } from '../../../common/events/domain-event.bus';
import { DOMAIN_EVENTS } from '../../../common/events/domain-events';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { PrismaService } from '../../../database/prisma.service';
import {
  RefundPaymentDto,
  VoidPaymentDto,
} from '../dto/refund-payment.dto';
import { PaymentResponseDto } from '../dto/payment-response.dto';
import { toPaymentResponseDto } from '../mappers/payment.mapper';
import { InvoiceService } from './invoice.service';
import { PaymentValidationService } from './payment-validation.service';

/**
 * Refund behavior (documented):
 * - Creates a compensating Payment (purpose=REFUND, negative totalAmount).
 * - Marks original payment REFUNDED.
 * - Marks linked invoice REFUNDED.
 * - Does NOT cancel, reactivate, or shorten the subscription.
 *   Ops must use subscription cancel/freeze workflows separately.
 */
@Injectable()
export class RefundService {
  private readonly logger = new Logger(RefundService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly validation: PaymentValidationService,
    private readonly invoices: InvoiceService,
    private readonly events: DomainEventBus,
  ) {}

  async refund(
    actor: AuthenticatedUser,
    paymentId: string,
    dto: RefundPaymentDto,
  ): Promise<PaymentResponseDto> {
    const result = await this.prisma.$transaction(async (tx) => {
      const original = await this.validation.getPaymentOrThrow(
        actor.tenantId,
        paymentId,
        tx,
      );

      if (original.status === PaymentStatus.REFUNDED) {
        throw new BadRequestException({
          message: 'Payment is already refunded',
          errorCode: ErrorCode.PAYMENT_ALREADY_REFUNDED,
        });
      }

      if (original.status !== PaymentStatus.PAID) {
        throw new BadRequestException({
          message: 'Only PAID payments can be refunded',
          errorCode: ErrorCode.PAYMENT_NOT_REFUNDABLE,
        });
      }

      this.validation.assertTransition(
        original.status,
        PaymentStatus.REFUNDED,
      );

      const refundTotal =
        dto.amount !== undefined
          ? new Prisma.Decimal(dto.amount.toFixed(2))
          : new Prisma.Decimal(original.totalAmount.toString());

      if (refundTotal.lte(0) || refundTotal.gt(original.totalAmount)) {
        throw new BadRequestException({
          message: 'Refund amount must be > 0 and <= original totalAmount',
          errorCode: ErrorCode.PAYMENT_AMOUNT_MISMATCH,
        });
      }

      const ratio = refundTotal.div(original.totalAmount);
      const refundTax = new Prisma.Decimal(original.taxAmount.toString())
        .mul(ratio)
        .toDecimalPlaces(2);
      const refundAmount = refundTotal.sub(refundTax);

      await tx.payment.update({
        where: { id: original.id },
        data: {
          status: PaymentStatus.REFUNDED,
          updatedBy: actor.id,
        },
      });

      if (original.invoice) {
        await this.invoices.markRefunded(
          actor.tenantId,
          original.invoice.id,
          actor.id,
          tx,
        );
      }

      const compensating = await tx.payment.create({
        data: {
          tenantId: actor.tenantId,
          subscriptionId: original.subscriptionId,
          customerId: original.customerId,
          parentPaymentId: original.id,
          amount: refundAmount.neg(),
          taxAmount: refundTax.neg(),
          totalAmount: refundTotal.neg(),
          currency: original.currency,
          paymentMethod: original.paymentMethod,
          purpose: PaymentPurpose.REFUND,
          status: PaymentStatus.PAID,
          paidAt: new Date(),
          notes: dto.reason?.trim() || null,
          createdBy: actor.id,
          updatedBy: actor.id,
        },
        include: { invoice: { select: { id: true } } },
      });

      await tx.financialEvent.create({
        data: {
          tenantId: actor.tenantId,
          paymentId: original.id,
          invoiceId: original.invoice?.id ?? null,
          eventType: FinancialEventType.PAYMENT_REFUNDED,
          metadata: {
            refundPaymentId: compensating.id,
            refundTotal: refundTotal.toString(),
            reason: dto.reason?.trim() || null,
            subscriptionUnchanged: true,
          },
          createdBy: actor.id,
        },
      });

      return compensating;
    });

    this.logger.log(
      `Payment refunded originalPaymentId=${paymentId} refundPaymentId=${result.id} tenantId=${actor.tenantId}`,
    );

    await this.events.publish(DOMAIN_EVENTS.PAYMENT_REFUNDED, actor.tenantId, {
      paymentId: result.id,
      parentPaymentId: paymentId,
      subscriptionId: result.subscriptionId,
      customerId: result.customerId,
      totalAmount: result.totalAmount.toString(),
      currency: result.currency,
      paymentMethod: result.paymentMethod,
      paidAt: (result.paidAt ?? new Date()).toISOString(),
      actorUserId: actor.id,
    });

    return toPaymentResponseDto(result);
  }

  async void(
    actor: AuthenticatedUser,
    paymentId: string,
    dto: VoidPaymentDto,
  ): Promise<PaymentResponseDto> {
    const voided = await this.prisma.$transaction(async (tx) => {
      const payment = await this.validation.getPaymentOrThrow(
        actor.tenantId,
        paymentId,
        tx,
      );

      if (payment.status !== PaymentStatus.PENDING) {
        throw new BadRequestException({
          message: 'Only PENDING payments can be voided before settlement',
          errorCode: ErrorCode.PAYMENT_NOT_VOIDABLE,
        });
      }

      this.validation.assertTransition(payment.status, PaymentStatus.VOIDED);

      const updated = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.VOIDED,
          notes: dto.reason?.trim()
            ? [payment.notes, `Void: ${dto.reason.trim()}`]
                .filter(Boolean)
                .join(' | ')
            : payment.notes,
          updatedBy: actor.id,
        },
        include: { invoice: { select: { id: true } } },
      });

      await tx.financialEvent.create({
        data: {
          tenantId: actor.tenantId,
          paymentId: payment.id,
          eventType: FinancialEventType.PAYMENT_VOIDED,
          metadata: { reason: dto.reason?.trim() || null },
          createdBy: actor.id,
        },
      });

      return updated;
    });

    this.logger.log(
      `Payment voided paymentId=${paymentId} tenantId=${actor.tenantId}`,
    );

    return toPaymentResponseDto(voided);
  }
}
