import { INestApplication } from '@nestjs/common';
import {
  DurationUnit,
  PaymentMethod,
  PaymentPurpose,
  PaymentStatus,
  SubscriptionStatus,
} from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';
import { ErrorCode } from '../src/common/constants/error-codes';
import { PrismaService } from '../src/database/prisma.service';
import { createE2eApp } from './helpers/create-e2e-app';
import {
  cleanupTenantUsers,
  seedOwnerStaffAndPeerTenant,
} from './helpers/e2e-auth.helper';

describe('Payments & Invoices (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const suffix = Date.now();
  let ownerToken = '';
  let staffToken = '';
  let otherToken = '';
  let tenantId = '';
  let ownerEmail = '';
  let staffEmail = '';
  let otherEmail = '';
  let customerId = '';
  let planId = '';
  let pendingSubId = '';
  let activeSubId = '';
  let paidPaymentId = '';
  let invoiceId = '';

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp());
    const fixture = await seedOwnerStaffAndPeerTenant(app, suffix, 'Pay');
    ownerToken = fixture.ownerToken;
    staffToken = fixture.staffToken;
    otherToken = fixture.otherToken;
    tenantId = fixture.tenantId;
    ownerEmail = fixture.ownerEmail;
    staffEmail = fixture.staffEmail;
    otherEmail = fixture.otherEmail;

    const customer = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Pat',
        lastName: 'Member',
        email: `pat.s6.${suffix}@example.com`,
      })
      .expect(201);
    customerId = customer.body.data.id;

    const plan = await request(app.getHttpServer())
      .post('/api/v1/membership-plans')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: `Pay Plan ${suffix}`,
        duration: 1,
        durationUnit: DurationUnit.MONTH,
        price: 1000,
        joiningFee: 100,
        taxPercentage: 18,
        freezeAllowed: true,
        freezeDaysPerYear: 7,
      })
      .expect(201);
    planId = plan.body.data.id;

    const pending = await request(app.getHttpServer())
      .post('/api/v1/subscriptions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId,
        membershipPlanId: planId,
        startPending: true,
      })
      .expect(201);
    pendingSubId = pending.body.data.id;
    expect(pending.body.data.status).toBe(SubscriptionStatus.PENDING);
  });

  afterAll(async () => {
    await prisma.financialEvent.deleteMany({ where: { tenantId } });
    await prisma.invoice.deleteMany({ where: { tenantId } });
    await prisma.payment.deleteMany({ where: { tenantId } });
    await prisma.invoiceSequence.deleteMany({ where: { tenantId } });
    await prisma.subscriptionLifecycleEvent.deleteMany({ where: { tenantId } });
    await prisma.subscription.deleteMany({ where: { tenantId } });
    await prisma.membershipPlan.deleteMany({ where: { tenantId } });
    await prisma.customer.deleteMany({ where: { tenantId } });
    await cleanupTenantUsers(prisma, [ownerEmail, staffEmail, otherEmail]);
    await app.close();
  });

  it('blocks STAFF from creating payments', async () => {
    const denied = await request(app.getHttpServer())
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        subscriptionId: pendingSubId,
        paymentMethod: PaymentMethod.CASH,
      })
      .expect(403);

    expect(denied.body.errorCode).toBe(ErrorCode.AUTH_FORBIDDEN);
  });

  it('records successful payment, generates invoice, activates PENDING subscription', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        subscriptionId: pendingSubId,
        paymentMethod: PaymentMethod.CASH,
        purpose: PaymentPurpose.PURCHASE,
        status: PaymentStatus.PAID,
        transactionReference: `txn-success-${suffix}`,
      })
      .expect(201);

    paidPaymentId = response.body.data.id;
    invoiceId = response.body.data.invoiceId;
    expect(response.body.data.status).toBe(PaymentStatus.PAID);
    expect(response.body.data.totalAmount).toBe('1280');
    expect(invoiceId).toBeTruthy();

    const sub = await request(app.getHttpServer())
      .get(`/api/v1/subscriptions/${pendingSubId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(sub.body.data.status).toBe(SubscriptionStatus.ACTIVE);

    const invoice = await request(app.getHttpServer())
      .get(`/api/v1/invoices/${invoiceId}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(invoice.body.data.paymentId).toBe(paidPaymentId);
    expect(invoice.body.data.invoiceNumber).toMatch(/^INV-\d{4}-\d{6}$/);
  });

  it('rejects duplicate transaction reference', async () => {
    const customer2 = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Dup',
        lastName: 'Member',
        email: `dup.s6.${suffix}@example.com`,
      })
      .expect(201);

    const sub = await request(app.getHttpServer())
      .post('/api/v1/subscriptions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId: customer2.body.data.id,
        membershipPlanId: planId,
      })
      .expect(201);

    const denied = await request(app.getHttpServer())
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        subscriptionId: sub.body.data.id,
        paymentMethod: PaymentMethod.UPI,
        transactionReference: `txn-success-${suffix}`,
      })
      .expect(400);

    expect(denied.body.errorCode).toBe(ErrorCode.PAYMENT_DUPLICATE_REFERENCE);
  });

  it('rejects amount mismatch against subscription snapshot', async () => {
    const customer3 = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Amt',
        lastName: 'Member',
        email: `amt.s6.${suffix}@example.com`,
      })
      .expect(201);

    const sub = await request(app.getHttpServer())
      .post('/api/v1/subscriptions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId: customer3.body.data.id,
        membershipPlanId: planId,
      })
      .expect(201);

    const denied = await request(app.getHttpServer())
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        subscriptionId: sub.body.data.id,
        paymentMethod: PaymentMethod.CASH,
        totalAmount: 50,
      })
      .expect(400);

    expect(denied.body.errorCode).toBe(ErrorCode.PAYMENT_AMOUNT_MISMATCH);
  });

  it('voids PENDING payment and blocks void of PAID', async () => {
    const customer4 = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Void',
        lastName: 'Member',
        email: `void.s6.${suffix}@example.com`,
      })
      .expect(201);

    const sub = await request(app.getHttpServer())
      .post('/api/v1/subscriptions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId: customer4.body.data.id,
        membershipPlanId: planId,
        startPending: true,
      })
      .expect(201);

    const pendingPay = await request(app.getHttpServer())
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        subscriptionId: sub.body.data.id,
        paymentMethod: PaymentMethod.CARD,
        status: PaymentStatus.PENDING,
        transactionReference: `txn-pending-${suffix}`,
      })
      .expect(201);

    expect(pendingPay.body.data.invoiceId).toBeNull();

    const voided = await request(app.getHttpServer())
      .post(`/api/v1/payments/${pendingPay.body.data.id}/void`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ reason: 'Abandoned checkout' })
      .expect(200);
    expect(voided.body.data.status).toBe(PaymentStatus.VOIDED);

    const denyVoidPaid = await request(app.getHttpServer())
      .post(`/api/v1/payments/${paidPaymentId}/void`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({})
      .expect(400);
    expect(denyVoidPaid.body.errorCode).toBe(ErrorCode.PAYMENT_NOT_VOIDABLE);
  });

  it('renewal payment extends subscription endDate', async () => {
    const customer5 = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Ren',
        lastName: 'Member',
        email: `ren.s6.${suffix}@example.com`,
      })
      .expect(201);

    const sub = await request(app.getHttpServer())
      .post('/api/v1/subscriptions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId: customer5.body.data.id,
        membershipPlanId: planId,
      })
      .expect(201);
    activeSubId = sub.body.data.id;
    const beforeEnd = new Date(sub.body.data.endDate).getTime();

    await request(app.getHttpServer())
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        subscriptionId: activeSubId,
        paymentMethod: PaymentMethod.UPI,
        purpose: PaymentPurpose.RENEWAL,
        // renewal amount still uses current snapshot on subscription
        transactionReference: `txn-renew-${suffix}`,
      })
      .expect(201);

    const after = await request(app.getHttpServer())
      .get(`/api/v1/subscriptions/${activeSubId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(new Date(after.body.data.endDate).getTime()).toBeGreaterThan(
      beforeEnd,
    );
  });

  it('refunds create compensating payment without changing subscription', async () => {
    const before = await request(app.getHttpServer())
      .get(`/api/v1/subscriptions/${pendingSubId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    const refund = await request(app.getHttpServer())
      .post(`/api/v1/payments/${paidPaymentId}/refund`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ reason: 'Customer request' })
      .expect(200);

    expect(refund.body.data.purpose).toBe(PaymentPurpose.REFUND);
    expect(Number(refund.body.data.totalAmount)).toBeLessThan(0);
    expect(refund.body.data.parentPaymentId).toBe(paidPaymentId);

    const original = await request(app.getHttpServer())
      .get(`/api/v1/payments/${paidPaymentId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(original.body.data.status).toBe(PaymentStatus.REFUNDED);

    const after = await request(app.getHttpServer())
      .get(`/api/v1/subscriptions/${pendingSubId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(after.body.data.status).toBe(before.body.data.status);
    expect(after.body.data.endDate).toBe(before.body.data.endDate);
  });

  it('enforces tenant isolation on payments and invoices', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/payments/${paidPaymentId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/v1/invoices/${invoiceId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);
  });

  it('lists payments and invoices for STAFF read access', async () => {
    const payments = await request(app.getHttpServer())
      .get('/api/v1/payments')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(payments.body.data.length).toBeGreaterThanOrEqual(1);

    const invoices = await request(app.getHttpServer())
      .get('/api/v1/invoices')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(invoices.body.data.length).toBeGreaterThanOrEqual(1);
  });
});
