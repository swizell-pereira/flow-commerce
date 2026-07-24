import { Prisma } from '@prisma/client';

/** Serialize Prisma Decimal (or number/string) for JSON-safe API responses. */
export function decimalToString(
  value: Prisma.Decimal | number | string,
): string {
  return value.toString();
}
