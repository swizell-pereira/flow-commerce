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
import { throwIfUniqueConstraint } from '../../../common/utils/prisma-errors.util';
import { PrismaService } from '../../../database/prisma.service';
import { CreatePaymentDto } from '../dto/create-payment.dto';
import { PaymentResponseDto } from '../dto/payment-response.dto';
import { toPaymentResponseDto } from '../mappers/payment.mapper';
import { InvoiceService } from './invoice.service';
import { PaymentValidationService } from './payment-validation.service';

@Injectable()
export class PaymentProcessingService {
  private readonly logger = new Logger(PaymentProcessingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly validation: PaymentValidationService,
    private readonly invoices: InvoiceService,
    private readonly events: DomainEventBus,
  ) {}

  async create(
    actor: AuthenticatedUser,
    dto: CreatePaymentDto,
  ): Promise<PaymentResponseDto> {
    const requestedStatus = dto.status ?? PaymentStatus.PAID;
    if (
      requestedStatus !== PaymentStatus.PENDING &&
      requestedStatus !== PaymentStatus.PAID &&
      requestedStatus !== PaymentStatus.FAILED
    ) {
      throw new BadRequestException({
        message: 'Create payment status must be PENDING, PAID, or FAILED',
        errorCode: ErrorCode.PAYMENT_INVALID_TRANSITION,
      });
    }

    if (dto.purpose === PaymentPurpose.REFUND) {
      throw new BadRequestException({
        message: 'Use the refund endpoint to create refund payments',
        errorCode: ErrorCode.BAD_REQUEST,
      });
    }

    try {
      const payment = await this.prisma.$transaction(async (tx) => {
        const subscription = await this.validation.getSubscriptionOrThrow(
          actor.tenantId,
          dto.subscriptionId,
          tx,
        );
        this.validation.assertPayableSubscription(subscription);

        const discountAmount = new Prisma.Decimal(
          (dto.discountAmount ?? 0).toFixed(2),
        );
        if (discountAmount.gt(0) && !dto.discountReason?.trim()) {
          throw new BadRequestException({
            message: 'discountReason is required when discountAmount > 0',
            errorCode: ErrorCode.PAYMENT_DISCOUNT_INVALID,
          });
        }

        const expectedTotal = new Prisma.Decimal(
          subscription.amountPaid.toString(),
        ).sub(discountAmount);
        const totalAmount =
          dto.totalAmount !== undefined
            ? new Prisma.Decimal(dto.totalAmount.toFixed(2))
            : expectedTotal;

        this.validation.assertAmountMatchesSnapshot(
          subscription,
          totalAmount,
          discountAmount,
        );

        const transactionReference =
          dto.transactionReference?.trim() || null;
        await this.validation.assertTransactionReferenceAvailable(
          actor.tenantId,
          transactionReference,
          tx,
        );

        const taxAmount = new Prisma.Decimal(
          subscription.planPrice.toString(),
        )
          .mul(subscription.taxPercentage)
          .div(100);
        const amount = totalAmount.sub(taxAmount);
        const safeAmount = amount.lt(0) ? new Prisma.Decimal(0) : amount;

        const purpose = dto.purpose ?? PaymentPurpose.PURCHASE;
        const paidAt =
          requestedStatus === PaymentStatus.PAID ? new Date() : null;

        const created = await tx.payment.create({
          data: {
            tenantId: actor.tenantId,
            subscriptionId: subscription.id,
            customerId: subscription.customerId,
            amount: safeAmount,
            taxAmount,
            totalAmount,
            currency: subscription.currency,
            paymentMethod: dto.paymentMethod,
            purpose,
            transactionReference,
            paymentGateway: dto.paymentGateway?.trim() || null,
            gatewayReference: dto.gatewayReference?.trim() || null,
            status: requestedStatus,
            discountAmount,
            discountReason: dto.discountReason?.trim() || null,
            paidAt,
            notes: dto.notes?.trim() || null,
            createdBy: actor.id,
            updatedBy: actor.id,
          },
          include: { invoice: { select: { id: true } } },
        });

        await tx.financialEvent.create({
          data: {
            tenantId: actor.tenantId,
            paymentId: created.id,
            eventType: FinancialEventType.PAYMENT_CREATED,
            metadata: {
              status: requestedStatus,
              purpose,
              totalAmount: totalAmount.toString(),
            },
            createdBy: actor.id,
          },
        });

        if (requestedStatus === PaymentStatus.FAILED) {
          await tx.financialEvent.create({
            data: {
              tenantId: actor.tenantId,
              paymentId: created.id,
              eventType: FinancialEventType.PAYMENT_FAILED,
              createdBy: actor.id,
            },
          });
          return created;
        }

        if (requestedStatus === PaymentStatus.PENDING) {
          return created;
        }

        // PAID — invoice + subscription side effects
        const invoice = await this.invoices.createForSuccessfulPayment(
          {
            tenantId: actor.tenantId,
            subscriptionId: subscription.id,
            customerId: subscription.customerId,
            paymentId: created.id,
            subtotal: safeAmount,
            taxAmount,
            totalAmount,
            currency: subscription.currency,
            createdBy: actor.id,
          },
          tx,
        );

        await tx.financialEvent.create({
          data: {
            tenantId: actor.tenantId,
            paymentId: created.id,
            invoiceId: invoice.id,
            eventType: FinancialEventType.PAYMENT_SUCCEEDED,
            createdBy: actor.id,
          },
        });

        await tx.financialEvent.create({
          data: {
            tenantId: actor.tenantId,
            paymentId: created.id,
            invoiceId: invoice.id,
            eventType: FinancialEventType.INVOICE_GENERATED,
            metadata: { invoiceNumber: invoice.invoiceNumber },
            createdBy: actor.id,
          },
        });

        // Subscription activation/renewal happens via PaymentSucceeded domain event
        // (in-process listener now; RabbitMQ consumers after extraction).

        return tx.payment.findFirstOrThrow({
          where: { id: created.id, tenantId: actor.tenantId },
          include: { invoice: { select: { id: true } } },
        });
      });

      if (payment.status === PaymentStatus.PAID) {
        await this.events.publish(DOMAIN_EVENTS.PAYMENT_SUCCEEDED, actor.tenantId, {
          paymentId: payment.id,
          subscriptionId: payment.subscriptionId,
          customerId: payment.customerId,
          purpose: payment.purpose,
          totalAmount: payment.totalAmount.toString(),
          currency: payment.currency,
          paymentMethod: payment.paymentMethod,
          paidAt: (payment.paidAt ?? new Date()).toISOString(),
          actorUserId: actor.id,
        });

        if (payment.invoice?.id) {
          const invoice = await this.prisma.invoice.findFirst({
            where: { id: payment.invoice.id, tenantId: actor.tenantId },
          });
          if (invoice) {
            await this.events.publish(
              DOMAIN_EVENTS.INVOICE_GENERATED,
              actor.tenantId,
              {
                invoiceId: invoice.id,
                invoiceNumber: invoice.invoiceNumber,
                paymentId: payment.id,
                subscriptionId: payment.subscriptionId,
                customerId: payment.customerId,
                totalAmount: invoice.totalAmount.toString(),
                currency: invoice.currency,
              },
            );
          }
        }
      }

      this.logger.log(
        `Payment created paymentId=${payment.id} status=${payment.status} tenantId=${actor.tenantId} actorUserId=${actor.id}`,
      );

      return toPaymentResponseDto(payment);
    } catch (error) {
      throwIfUniqueConstraint(
        error,
        'Duplicate transaction reference for this tenant',
        ErrorCode.PAYMENT_DUPLICATE_REFERENCE,
      );
    }
  }
}
