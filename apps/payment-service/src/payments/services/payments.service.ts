import { Injectable } from '@nestjs/common';
import { Payment, Prisma } from '@prisma/client';
import { PageDto } from '../../common/dto/page.dto';
import { ResponsePayload } from '../../common/interfaces/api-response.interface';
import { buildOrderBy } from '../../common/utils/prisma-query.util';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import { PrismaService } from '../../database/prisma.service';
import { PAYMENT_SORT_FIELDS } from '../constants/payment.constants';
import { CreatePaymentDto } from '../dto/create-payment.dto';
import { InvoiceQueryDto } from '../dto/invoice-query.dto';
import { InvoiceResponseDto } from '../dto/invoice-response.dto';
import { PaymentQueryDto } from '../dto/payment-query.dto';
import { PaymentResponseDto } from '../dto/payment-response.dto';
import {
  RefundPaymentDto,
  VoidPaymentDto,
} from '../dto/refund-payment.dto';
import { toPaymentResponseDto } from '../mappers/payment.mapper';
import { PaymentAccessPolicy } from '../policies/payment-access.policy';
import { InvoiceService } from './invoice.service';
import { PaymentProcessingService } from './payment-processing.service';
import { PaymentValidationService } from './payment-validation.service';
import { RefundService } from './refund.service';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessPolicy: PaymentAccessPolicy,
    private readonly validation: PaymentValidationService,
    private readonly processing: PaymentProcessingService,
    private readonly refunds: RefundService,
    private readonly invoices: InvoiceService,
  ) {}

  create(
    actor: AuthenticatedUser,
    dto: CreatePaymentDto,
  ): Promise<PaymentResponseDto> {
    this.accessPolicy.assertCanCreate(actor);
    return this.processing.create(actor, dto);
  }

  async findOne(
    actor: AuthenticatedUser,
    paymentId: string,
  ): Promise<PaymentResponseDto> {
    this.accessPolicy.assertCanRead(actor);
    const payment = await this.validation.getPaymentOrThrow(
      actor.tenantId,
      paymentId,
    );
    return toPaymentResponseDto(payment);
  }

  async findMany(
    actor: AuthenticatedUser,
    query: PaymentQueryDto,
  ): Promise<ResponsePayload<PaymentResponseDto[]>> {
    this.accessPolicy.assertCanRead(actor);

    const where: Prisma.PaymentWhereInput = {
      tenantId: actor.tenantId,
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.subscriptionId
        ? { subscriptionId: query.subscriptionId }
        : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.paymentMethod
        ? { paymentMethod: query.paymentMethod }
        : {}),
      ...(query.paidFrom || query.paidTo
        ? {
            paidAt: {
              ...(query.paidFrom ? { gte: new Date(query.paidFrom) } : {}),
              ...(query.paidTo ? { lte: new Date(query.paidTo) } : {}),
            },
          }
        : {}),
      ...(query.minAmount !== undefined || query.maxAmount !== undefined
        ? {
            totalAmount: {
              ...(query.minAmount !== undefined
                ? { gte: query.minAmount }
                : {}),
              ...(query.maxAmount !== undefined
                ? { lte: query.maxAmount }
                : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              {
                transactionReference: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                gatewayReference: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                customerFirstName: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                customerLastName: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                customerEmail: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        include: { invoice: { select: { id: true } } },
        skip: query.skip,
        take: query.pageSize,
        orderBy: buildOrderBy(
          query.sortBy,
          query.sortOrder,
          [...PAYMENT_SORT_FIELDS],
          'createdAt',
        ),
      }),
    ]);

    return PageDto.of(
      rows.map((row: Payment & { invoice: { id: string } | null }) =>
        toPaymentResponseDto(row),
      ),
      query,
      total,
    );
  }

  refund(
    actor: AuthenticatedUser,
    paymentId: string,
    dto: RefundPaymentDto,
  ): Promise<PaymentResponseDto> {
    this.accessPolicy.assertCanRefund(actor);
    return this.refunds.refund(actor, paymentId, dto);
  }

  voidPayment(
    actor: AuthenticatedUser,
    paymentId: string,
    dto: VoidPaymentDto,
  ): Promise<PaymentResponseDto> {
    this.accessPolicy.assertCanVoid(actor);
    return this.refunds.void(actor, paymentId, dto);
  }

  findInvoices(
    actor: AuthenticatedUser,
    query: InvoiceQueryDto,
  ): Promise<ResponsePayload<InvoiceResponseDto[]>> {
    this.accessPolicy.assertCanRead(actor);
    return this.invoices.search(actor.tenantId, query);
  }

  findInvoice(
    actor: AuthenticatedUser,
    invoiceId: string,
  ): Promise<InvoiceResponseDto> {
    this.accessPolicy.assertCanRead(actor);
    return this.invoices.findOne(actor.tenantId, invoiceId);
  }
}
