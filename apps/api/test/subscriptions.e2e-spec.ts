import { INestApplication } from '@nestjs/common';
import {
  DurationUnit,
  MembershipPlanStatus,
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

describe('Subscriptions (e2e)', () => {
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
  let goldPlanId = '';
  let silverPlanId = '';
  let bronzePlanId = '';
  let subscriptionId = '';

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp());
    const fixture = await seedOwnerStaffAndPeerTenant(app, suffix, 'Sub');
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
        firstName: 'Jane',
        lastName: 'Member',
        email: `jane.s5.${suffix}@example.com`,
        phone: '+919876543210',
      })
      .expect(201);
    customerId = customer.body.data.id;

    const gold = await request(app.getHttpServer())
      .post('/api/v1/membership-plans')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: `Gold ${suffix}`,
        duration: 1,
        durationUnit: DurationUnit.MONTH,
        price: 2000,
        joiningFee: 200,
        taxPercentage: 18,
        freezeAllowed: true,
        freezeDaysPerYear: 14,
        status: MembershipPlanStatus.ACTIVE,
      })
      .expect(201);
    goldPlanId = gold.body.data.id;

    const silver = await request(app.getHttpServer())
      .post('/api/v1/membership-plans')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: `Silver ${suffix}`,
        duration: 1,
        durationUnit: DurationUnit.MONTH,
        price: 1000,
        joiningFee: 100,
        taxPercentage: 18,
        freezeAllowed: true,
        freezeDaysPerYear: 7,
      })
      .expect(201);
    silverPlanId = silver.body.data.id;

    const bronze = await request(app.getHttpServer())
      .post('/api/v1/membership-plans')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: `Bronze ${suffix}`,
        duration: 1,
        durationUnit: DurationUnit.MONTH,
        price: 500,
        joiningFee: 50,
        taxPercentage: 18,
      })
      .expect(201);
    bronzePlanId = bronze.body.data.id;
  });

  afterAll(async () => {
    await prisma.subscriptionLifecycleEvent.deleteMany({ where: { tenantId } });
    await prisma.subscription.deleteMany({ where: { tenantId } });
    await prisma.membershipPlan.deleteMany({ where: { tenantId } });
    await prisma.customer.deleteMany({ where: { tenantId } });
    await cleanupTenantUsers(prisma, [ownerEmail, staffEmail, otherEmail]);
    await app.close();
  });

  it('creates a subscription with pricing snapshot', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/subscriptions')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        customerId,
        membershipPlanId: silverPlanId,
        startDate: '2026-07-01',
      })
      .expect(201);

    subscriptionId = response.body.data.id;
    expect(response.body.data.status).toBe(SubscriptionStatus.ACTIVE);
    expect(response.body.data.planPrice).toBe('1000');
    expect(response.body.data.joiningFee).toBe('100');
    expect(response.body.data.amountPaid).toBe('1280');
    expect(response.body.data.endDate).toBeTruthy();
  });

  it('blocks duplicate active subscription for same customer', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/subscriptions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId,
        membershipPlanId: goldPlanId,
      })
      .expect(409);

    expect(response.body.errorCode).toBe(ErrorCode.SUBSCRIPTION_ALREADY_ACTIVE);
  });

  it('lists and filters subscriptions', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/subscriptions')
      .query({ status: SubscriptionStatus.ACTIVE, customerId })
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(response.body.data.length).toBeGreaterThanOrEqual(1);
    expect(response.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('enforces tenant isolation', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/subscriptions/${subscriptionId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);
  });

  it('freezes and unfreezes', async () => {
    const frozen = await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${subscriptionId}/freeze`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ days: 3 })
      .expect(200);

    expect(frozen.body.data.status).toBe(SubscriptionStatus.FROZEN);
    expect(frozen.body.data.freezeStartDate).toBeTruthy();

    const active = await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${subscriptionId}/unfreeze`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    expect(active.body.data.status).toBe(SubscriptionStatus.ACTIVE);
    expect(active.body.data.freezeStartDate).toBeNull();
    expect(active.body.data.freezeDaysUsedYear).toBeGreaterThanOrEqual(1);
  });

  it('renews and extends endDate', async () => {
    const before = await request(app.getHttpServer())
      .get(`/api/v1/subscriptions/${subscriptionId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    const renewed = await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${subscriptionId}/renew`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    expect(renewed.body.data.status).toBe(SubscriptionStatus.ACTIVE);
    expect(new Date(renewed.body.data.endDate).getTime()).toBeGreaterThan(
      new Date(before.body.data.endDate).getTime(),
    );
    expect(renewed.body.data.amountPaid).toBe('1180');
  });

  it('upgrades to a higher-priced plan', async () => {
    const upgraded = await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${subscriptionId}/upgrade`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ membershipPlanId: goldPlanId })
      .expect(200);

    expect(upgraded.body.data.membershipPlanId).toBe(goldPlanId);
    expect(upgraded.body.data.planPrice).toBe('2000');
    expect(upgraded.body.data.amountPaid).toBe('2360');
  });

  it('downgrades to a lower-priced plan', async () => {
    const downgraded = await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${subscriptionId}/downgrade`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ membershipPlanId: bronzePlanId })
      .expect(200);

    expect(downgraded.body.data.membershipPlanId).toBe(bronzePlanId);
    expect(downgraded.body.data.planPrice).toBe('500');
  });

  it('blocks staff from cancel / upgrade', async () => {
    const cancelDenied = await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${subscriptionId}/cancel`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ reason: 'nope' })
      .expect(403);

    expect(cancelDenied.body.errorCode).toBe(ErrorCode.AUTH_FORBIDDEN);

    await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${subscriptionId}/upgrade`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ membershipPlanId: goldPlanId })
      .expect(403);
  });

  it('cancels subscription and rejects renew after cancel', async () => {
    const cancelled = await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${subscriptionId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ reason: 'Moving cities' })
      .expect(200);

    expect(cancelled.body.data.status).toBe(SubscriptionStatus.CANCELLED);
    expect(cancelled.body.data.cancellationReason).toBe('Moving cities');
    expect(cancelled.body.data.autoRenew).toBe(false);

    const renewDenied = await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${subscriptionId}/renew`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(400);

    expect(renewDenied.body.errorCode).toBe(
      ErrorCode.SUBSCRIPTION_INVALID_TRANSITION,
    );
  });

  it('rejects invalid status transitions', async () => {
    const customer2 = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Bob',
        lastName: 'Member',
        email: `bob.s5.${suffix}@example.com`,
      })
      .expect(201);

    const created = await request(app.getHttpServer())
      .post('/api/v1/subscriptions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId: customer2.body.data.id,
        membershipPlanId: silverPlanId,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${created.body.data.id}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ reason: 'done' })
      .expect(200);

    const freezeDenied = await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${created.body.data.id}/freeze`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ days: 2 })
      .expect(400);

    expect(freezeDenied.body.errorCode).toBe(
      ErrorCode.SUBSCRIPTION_INVALID_TRANSITION,
    );
  });
});
