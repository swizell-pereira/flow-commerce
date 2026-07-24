import { Injectable, NotFoundException } from '@nestjs/common';
import { Invoice, InvoiceStatus, Prisma } from '@prisma/client';
import { ErrorCode } from '../../../common/constants/error-codes';
import { PageDto } from '../../../common/dto/page.dto';
import type { ResponsePayload } from '../../../common/interfaces/api-response.interface';
import {
  buildOrderBy,
  buildSearchFilter,
} from '../../../common/utils/prisma-query.util';
import { PrismaService } from '../../../database/prisma.service';
import { INVOICE_SORT_FIELDS } from '../constants/payment.constants';
import { InvoiceQueryDto } from '../dto/invoice-query.dto';
import { InvoiceResponseDto } from '../dto/invoice-response.dto';
import { toInvoiceResponseDto } from '../mappers/payment.mapper';
import { InvoiceNumberService } from './invoice-number.service';

type DbClient = Prisma.TransactionClient | PrismaService;

@Injectable()
export class InvoiceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invoiceNumbers: InvoiceNumberService,
  ) {}

  async createForSuccessfulPayment(
    input: {
      tenantId: string;
      subscriptionId: string;
      customerId: string;
      paymentId: string;
      subtotal: Prisma.Decimal;
      taxAmount: Prisma.Decimal;
      totalAmount: Prisma.Decimal;
      currency: string;
      createdBy: string;
    },
    db: DbClient,
  ): Promise<Invoice> {
    const invoiceNumber = await this.invoiceNumbers.nextInvoiceNumber(
      input.tenantId,
      db,
    );
    const today = new Date();

    return db.invoice.create({
      data: {
        tenantId: input.tenantId,
        subscriptionId: input.subscriptionId,
        customerId: input.customerId,
        paymentId: input.paymentId,
        invoiceNumber,
        issueDate: today,
        dueDate: today,
        subtotal: input.subtotal,
        taxAmount: input.taxAmount,
        totalAmount: input.totalAmount,
        currency: input.currency,
        status: InvoiceStatus.PAID,
        createdBy: input.createdBy,
        updatedBy: input.createdBy,
      },
    });
  }

  async markRefunded(
    tenantId: string,
    invoiceId: string,
    actorId: string,
    db: DbClient,
  ): Promise<void> {
    await db.invoice.updateMany({
      where: { id: invoiceId, tenantId },
      data: {
        status: InvoiceStatus.REFUNDED,
        updatedBy: actorId,
      },
    });
  }

  async findOne(tenantId: string, invoiceId: string): Promise<InvoiceResponseDto> {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, tenantId },
    });

    if (!invoice) {
      throw new NotFoundException({
        message: 'Invoice not found',
        errorCode: ErrorCode.INVOICE_NOT_FOUND,
      });
    }

    return toInvoiceResponseDto(invoice);
  }

  async search(
    tenantId: string,
    query: InvoiceQueryDto,
  ): Promise<ResponsePayload<InvoiceResponseDto[]>> {
    const search = buildSearchFilter(query.search, ['invoiceNumber']);

    const where: Prisma.InvoiceWhereInput = {
      tenantId,
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.subscriptionId
        ? { subscriptionId: query.subscriptionId }
        : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.invoiceNumber
        ? {
            invoiceNumber: {
              contains: query.invoiceNumber,
              mode: 'insensitive',
            },
          }
        : {}),
      ...(query.issueFrom || query.issueTo
        ? {
            issueDate: {
              ...(query.issueFrom ? { gte: new Date(query.issueFrom) } : {}),
              ...(query.issueTo ? { lte: new Date(query.issueTo) } : {}),
            },
          }
        : {}),
      ...(search ?? {}),
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.invoice.count({ where }),
      this.prisma.invoice.findMany({
        where,
        skip: query.skip,
        take: query.pageSize,
        orderBy: buildOrderBy(
          query.sortBy,
          query.sortOrder,
          [...INVOICE_SORT_FIELDS],
          'issueDate',
        ),
      }),
    ]);

    return PageDto.of(
      rows.map((row) => toInvoiceResponseDto(row)),
      query,
      total,
    );
  }
}
