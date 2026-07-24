import { Decimal } from '@prisma/client/runtime/library';

export function decimalToString(value: Decimal | null | undefined): string {
  return value?.toString() ?? '0';
}
