import { Prisma } from '@prisma/client';

/** Base + joining fee + tax on base price (joining fee excluded from tax). */
export function calculatePayableAmount(
  price: Prisma.Decimal,
  joiningFee: Prisma.Decimal,
  taxPercentage: Prisma.Decimal,
): Prisma.Decimal {
  const taxAmount = price.mul(taxPercentage).div(100);
  return price.add(joiningFee).add(taxAmount);
}
