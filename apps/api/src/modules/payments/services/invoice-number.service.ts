import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma.service';

type DbClient = Prisma.TransactionClient | PrismaService;

@Injectable()
export class InvoiceNumberService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Allocates the next invoice number for a tenant inside the caller's transaction.
   * Format: INV-YYYY-000001
   */
  async nextInvoiceNumber(
    tenantId: string,
    db: DbClient = this.prisma,
  ): Promise<string> {
    const year = new Date().getUTCFullYear();

    const existing = await db.invoiceSequence.findUnique({
      where: { tenantId },
    });

    let nextValue: number;
    if (!existing) {
      await db.invoiceSequence.create({
        data: { tenantId, lastValue: 1 },
      });
      nextValue = 1;
    } else {
      const updated = await db.invoiceSequence.update({
        where: { tenantId },
        data: { lastValue: { increment: 1 } },
      });
      nextValue = updated.lastValue;
    }

    return `INV-${year}-${String(nextValue).padStart(6, '0')}`;
  }
}
