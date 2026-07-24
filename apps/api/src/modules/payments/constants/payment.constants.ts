import { PaymentStatus } from '@prisma/client';

export const PAYMENT_SORT_FIELDS = [
  'createdAt',
  'paidAt',
  'totalAmount',
  'status',
] as const;

export const INVOICE_SORT_FIELDS = [
  'createdAt',
  'issueDate',
  'totalAmount',
  'invoiceNumber',
  'status',
] as const;

export const PAYMENT_TRANSITIONS: Record<
  PaymentStatus,
  readonly PaymentStatus[]
> = {
  [PaymentStatus.PENDING]: [
    PaymentStatus.PAID,
    PaymentStatus.FAILED,
    PaymentStatus.VOIDED,
  ],
  [PaymentStatus.PAID]: [PaymentStatus.REFUNDED],
  [PaymentStatus.FAILED]: [],
  [PaymentStatus.REFUNDED]: [],
  [PaymentStatus.VOIDED]: [],
};
