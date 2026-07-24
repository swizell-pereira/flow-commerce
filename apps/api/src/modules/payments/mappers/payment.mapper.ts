import { Invoice, Payment } from '@prisma/client';
import { decimalToString } from '../../../common/utils/decimal.util';
import { InvoiceResponseDto } from '../dto/invoice-response.dto';
import { PaymentResponseDto } from '../dto/payment-response.dto';

type PaymentWithInvoice = Payment & {
  invoice?: { id: string } | null;
};

export function toPaymentResponseDto(
  payment: PaymentWithInvoice,
): PaymentResponseDto {
  return {
    id: payment.id,
    tenantId: payment.tenantId,
    subscriptionId: payment.subscriptionId,
    customerId: payment.customerId,
    invoiceId: payment.invoice?.id ?? null,
    parentPaymentId: payment.parentPaymentId,
    amount: decimalToString(payment.amount),
    taxAmount: decimalToString(payment.taxAmount),
    totalAmount: decimalToString(payment.totalAmount),
    discountAmount: decimalToString(payment.discountAmount),
    discountReason: payment.discountReason,
    currency: payment.currency,
    paymentMethod: payment.paymentMethod,
    purpose: payment.purpose,
    transactionReference: payment.transactionReference,
    paymentGateway: payment.paymentGateway,
    gatewayReference: payment.gatewayReference,
    status: payment.status,
    paidAt: payment.paidAt,
    notes: payment.notes,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}

export function toInvoiceResponseDto(invoice: Invoice): InvoiceResponseDto {
  return {
    id: invoice.id,
    tenantId: invoice.tenantId,
    subscriptionId: invoice.subscriptionId,
    customerId: invoice.customerId,
    paymentId: invoice.paymentId,
    invoiceNumber: invoice.invoiceNumber,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    subtotal: decimalToString(invoice.subtotal),
    taxAmount: decimalToString(invoice.taxAmount),
    totalAmount: decimalToString(invoice.totalAmount),
    currency: invoice.currency,
    status: invoice.status,
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
  };
}
