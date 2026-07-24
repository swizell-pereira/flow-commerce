import { BadRequestException } from '@nestjs/common';
import {
  PaymentMethod,
  PaymentPurpose,
  PaymentStatus,
  SubscriptionStatus,
} from '@prisma/client';
import { Prisma } from '@prisma/client';
import { ErrorCode } from '../../../common/constants/error-codes';
import { PaymentAccessPolicy } from '../policies/payment-access.policy';
import { InvoiceNumberService } from './invoice-number.service';
import { InvoiceService } from './invoice.service';
import { PaymentProcessingService } from './payment-processing.service';
import { PaymentValidationService } from './payment-validation.service';
import { PaymentsService } from './payments.service';
import { RefundService } from './refund.service';

describe('PaymentValidationService', () => {
  const validation = new PaymentValidationService({} as never);

  const subscription = {
    amountPaid: new Prisma.Decimal('1280'),
    status: SubscriptionStatus.ACTIVE,
  };

  it('accepts total matching snapshot minus discount', () => {
    expect(() =>
      validation.assertAmountMatchesSnapshot(
        subscription as never,
        new Prisma.Decimal('1180'),
        new Prisma.Decimal('100'),
      ),
    ).not.toThrow();
  });

  it('rejects amount mismatch', () => {
    expect(() =>
      validation.assertAmountMatchesSnapshot(
        subscription as never,
        new Prisma.Decimal('999'),
        new Prisma.Decimal(0),
      ),
    ).toThrow(BadRequestException);
  });

  it('allows PENDING → VOIDED', () => {
    expect(() =>
      validation.assertTransition(PaymentStatus.PENDING, PaymentStatus.VOIDED),
    ).not.toThrow();
  });

  it('rejects PAID → VOIDED', () => {
    expect(() =>
      validation.assertTransition(PaymentStatus.PAID, PaymentStatus.VOIDED),
    ).toThrow(BadRequestException);
  });
});

describe('PaymentsService RBAC', () => {
  it('blocks STAFF from creating payments', () => {
    const policy = new PaymentAccessPolicy();
    expect(() =>
      policy.assertCanCreate({
        id: 'u1',
        tenantId: 't1',
        role: 'STAFF',
      } as never),
    ).toThrow();
  });

  it('allows ADMIN to refund', () => {
    const policy = new PaymentAccessPolicy();
    expect(() =>
      policy.assertCanRefund({
        id: 'u1',
        tenantId: 't1',
        role: 'ADMIN',
      } as never),
    ).not.toThrow();
  });
});

describe('PaymentProcessingService', () => {
  const tenantId = 'tenant-1';
  const actor = {
    id: 'user-1',
    tenantId,
    role: 'OWNER',
    email: 'o@example.com',
    tokenVersion: 1,
  } as const;

  const subscription = {
    id: 'sub-1',
    tenantId,
    customerId: 'cust-1',
    status: SubscriptionStatus.PENDING,
    amountPaid: new Prisma.Decimal('1280'),
    planPrice: new Prisma.Decimal('1000'),
    joiningFee: new Prisma.Decimal('100'),
    taxPercentage: new Prisma.Decimal('18'),
    currency: 'INR',
    autoRenew: false,
    endDate: new Date('2026-08-01'),
    membershipPlan: {
      duration: 1,
      durationUnit: 'MONTH',
    },
  };

  let prisma: {
    subscription: {
      findFirst: jest.Mock;
      findFirstOrThrow: jest.Mock;
      update: jest.Mock;
    };
    payment: { create: jest.Mock; findFirst: jest.Mock; findFirstOrThrow: jest.Mock };
    financialEvent: { create: jest.Mock };
    invoice: { create: jest.Mock };
    invoiceSequence: { findUnique: jest.Mock; create: jest.Mock; update: jest.Mock };
    subscriptionLifecycleEvent: { create: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      subscription: {
        findFirst: jest.fn().mockResolvedValue(subscription),
        findFirstOrThrow: jest.fn().mockResolvedValue(subscription),
        update: jest.fn(),
      },
      payment: {
        create: jest.fn().mockResolvedValue({
          id: 'pay-1',
          tenantId,
          subscriptionId: 'sub-1',
          customerId: 'cust-1',
          parentPaymentId: null,
          amount: '1000',
          taxAmount: '180',
          totalAmount: '1280',
          discountAmount: '0',
          discountReason: null,
          currency: 'INR',
          paymentMethod: PaymentMethod.CASH,
          purpose: PaymentPurpose.PURCHASE,
          transactionReference: null,
          paymentGateway: null,
          gatewayReference: null,
          status: PaymentStatus.PAID,
          paidAt: new Date(),
          notes: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          invoice: { id: 'inv-1' },
        }),
        findFirst: jest.fn().mockResolvedValue(null),
        findFirstOrThrow: jest.fn(),
      },
      financialEvent: { create: jest.fn() },
      invoice: {
        create: jest.fn().mockResolvedValue({
          id: 'inv-1',
          invoiceNumber: 'INV-2026-000001',
        }),
        findFirst: jest.fn().mockResolvedValue({
          id: 'inv-1',
          invoiceNumber: 'INV-2026-000001',
          totalAmount: '1280',
          currency: 'INR',
        }),
      },
      invoiceSequence: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
        update: jest.fn(),
      },
      subscriptionLifecycleEvent: { create: jest.fn() },
      $transaction: jest.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)),
    };

    prisma.payment.findFirstOrThrow.mockResolvedValue({
      id: 'pay-1',
      tenantId,
      subscriptionId: 'sub-1',
      customerId: 'cust-1',
      parentPaymentId: null,
      amount: '1000',
      taxAmount: '180',
      totalAmount: '1280',
      discountAmount: '0',
      discountReason: null,
      currency: 'INR',
      paymentMethod: PaymentMethod.CASH,
      purpose: PaymentPurpose.PURCHASE,
      transactionReference: null,
      paymentGateway: null,
      gatewayReference: null,
      status: PaymentStatus.PAID,
      paidAt: new Date(),
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      invoice: { id: 'inv-1' },
    });
  });

  it('creates PAID payment, invoice, and publishes PaymentSucceeded', async () => {
    const validation = new PaymentValidationService(prisma as never);
    const invoiceNumbers = new InvoiceNumberService(prisma as never);
    const invoices = new InvoiceService(prisma as never, invoiceNumbers);
    const events = {
      publish: jest.fn().mockResolvedValue(undefined),
    };
    const processing = new PaymentProcessingService(
      prisma as never,
      validation,
      invoices,
      events as never,
    );

    const result = await processing.create(actor as never, {
      subscriptionId: 'sub-1',
      paymentMethod: PaymentMethod.CASH,
      purpose: PaymentPurpose.PURCHASE,
      status: PaymentStatus.PAID,
    });

    expect(result.status).toBe(PaymentStatus.PAID);
    expect(result.invoiceId).toBe('inv-1');
    expect(events.publish).toHaveBeenCalled();
    expect(prisma.financialEvent.create).toHaveBeenCalled();
    expect(ErrorCode.PAYMENT_AMOUNT_MISMATCH).toBe('PAYMENT_AMOUNT_MISMATCH');
  });
});

describe('module wiring smoke', () => {
  it('constructs PaymentsService', () => {
    const prisma = {} as never;
    const validation = new PaymentValidationService(prisma);
    const invoiceNumbers = new InvoiceNumberService(prisma);
    const invoices = new InvoiceService(prisma, invoiceNumbers);
    const events = { publish: jest.fn() } as never;
    const processing = new PaymentProcessingService(
      prisma,
      validation,
      invoices,
      events,
    );
    const refunds = new RefundService(prisma, validation, invoices, events);
    const policy = new PaymentAccessPolicy();
    expect(
      () =>
        new PaymentsService(
          prisma,
          policy,
          validation,
          processing,
          refunds,
          invoices,
          { isEnabled: () => false } as never,
        ),
    ).not.toThrow();
  });
});
