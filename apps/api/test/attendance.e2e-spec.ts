import { INestApplication } from '@nestjs/common';
import {
  AccessDenialReason,
  AccessStatus,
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

describe('Attendance (e2e)', () => {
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
  let subscriptionId = '';
  let attendanceId = '';

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp());
    const fixture = await seedOwnerStaffAndPeerTenant(app, suffix, 'Att');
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
        firstName: 'Alex',
        lastName: 'Athlete',
        email: `alex.s7.${suffix}@example.com`,
      })
      .expect(201);
    customerId = customer.body.data.id;

    const plan = await request(app.getHttpServer())
      .post('/api/v1/membership-plans')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: `Att Plan ${suffix}`,
        duration: 1,
        durationUnit: DurationUnit.MONTH,
        price: 500,
        maxVisitsPerDay: 2,
        freezeAllowed: true,
        freezeDaysPerYear: 14,
      })
      .expect(201);
    planId = plan.body.data.id;

    const sub = await request(app.getHttpServer())
      .post('/api/v1/subscriptions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId,
        membershipPlanId: planId,
      })
      .expect(201);
    subscriptionId = sub.body.data.id;
  });

  afterAll(async () => {
    await prisma.attendanceEvent.deleteMany({ where: { tenantId } });
    await prisma.attendance.deleteMany({ where: { tenantId } });
    await prisma.subscriptionLifecycleEvent.deleteMany({ where: { tenantId } });
    await prisma.subscription.deleteMany({ where: { tenantId } });
    await prisma.membershipPlan.deleteMany({ where: { tenantId } });
    await prisma.customer.deleteMany({ where: { tenantId } });
    await cleanupTenantUsers(prisma, [ownerEmail, staffEmail, otherEmail]);
    await app.close();
  });

  it('checks in successfully', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ customerId })
      .expect(201);

    attendanceId = response.body.data.id;
    expect(response.body.data.accessStatus).toBe(AccessStatus.ALLOWED);
    expect(response.body.data.subscriptionId).toBe(subscriptionId);
    expect(response.body.data.checkOutTime).toBeNull();
  });

  it('blocks double check-in and records denial audit', async () => {
    const denied = await request(app.getHttpServer())
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ customerId })
      .expect(400);

    expect(denied.body.errorCode).toBe(ErrorCode.ATTENDANCE_ACCESS_DENIED);
    expect(denied.body.meta.denialReason).toBe(
      AccessDenialReason.ALREADY_CHECKED_IN,
    );
    expect(denied.body.meta.attendance.accessStatus).toBe(AccessStatus.DENIED);

    const audits = await prisma.attendance.count({
      where: {
        tenantId,
        customerId,
        accessStatus: AccessStatus.DENIED,
        denialReason: AccessDenialReason.ALREADY_CHECKED_IN,
      },
    });
    expect(audits).toBeGreaterThanOrEqual(1);
  });

  it('checks out successfully', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/attendance/check-out')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ customerId })
      .expect(200);

    expect(response.body.data.id).toBe(attendanceId);
    expect(response.body.data.checkOutTime).toBeTruthy();
  });

  it('rejects checkout without check-in', async () => {
    const denied = await request(app.getHttpServer())
      .post('/api/v1/attendance/check-out')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ customerId })
      .expect(400);

    expect(denied.body.errorCode).toBe(ErrorCode.ATTENDANCE_NOT_CHECKED_IN);
  });

  it('denies frozen subscription', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${subscriptionId}/freeze`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ days: 3 })
      .expect(200);

    const denied = await request(app.getHttpServer())
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ customerId })
      .expect(400);

    expect(denied.body.meta.denialReason).toBe(
      AccessDenialReason.SUBSCRIPTION_FROZEN,
    );

    await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${subscriptionId}/unfreeze`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
  });

  it('denies cancelled subscription', async () => {
    const customer2 = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Bob',
        lastName: 'Cancel',
        email: `bob.s7.${suffix}@example.com`,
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

    await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${sub.body.data.id}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ reason: 'quit' })
      .expect(200);

    const denied = await request(app.getHttpServer())
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ customerId: customer2.body.data.id })
      .expect(400);

    expect(denied.body.meta.denialReason).toBe(
      AccessDenialReason.SUBSCRIPTION_CANCELLED,
    );
  });

  it('denies inactive customer', async () => {
    const customer3 = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Ina',
        lastName: 'Ctive',
        email: `ina.s7.${suffix}@example.com`,
        status: 'INACTIVE',
      })
      .expect(201);

    const denied = await request(app.getHttpServer())
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ customerId: customer3.body.data.id })
      .expect(400);

    expect(denied.body.meta.denialReason).toBe(
      AccessDenialReason.CUSTOMER_INACTIVE,
    );
  });

  it('denies inactive plan', async () => {
    const customer4 = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Plan',
        lastName: 'Off',
        email: `plan.s7.${suffix}@example.com`,
      })
      .expect(201);

    const plan = await request(app.getHttpServer())
      .post('/api/v1/membership-plans')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: `Inactive Plan ${suffix}`,
        duration: 1,
        durationUnit: DurationUnit.WEEK,
        price: 100,
      })
      .expect(201);

    const sub = await request(app.getHttpServer())
      .post('/api/v1/subscriptions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId: customer4.body.data.id,
        membershipPlanId: plan.body.data.id,
      })
      .expect(201);

    await prisma.membershipPlan.update({
      where: { id: plan.body.data.id },
      data: { status: MembershipPlanStatus.INACTIVE },
    });

    const denied = await request(app.getHttpServer())
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ customerId: customer4.body.data.id })
      .expect(400);

    expect(denied.body.meta.denialReason).toBe(
      AccessDenialReason.PLAN_INACTIVE,
    );

    await prisma.subscription.update({
      where: { id: sub.body.data.id },
      data: { status: SubscriptionStatus.CANCELLED },
    });
  });

  it('enforces visit limits', async () => {
    const limitedCustomer = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Lim',
        lastName: 'It',
        email: `lim.s7.${suffix}@example.com`,
      })
      .expect(201);

    const limitedPlan = await request(app.getHttpServer())
      .post('/api/v1/membership-plans')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: `Limit Plan ${suffix}`,
        duration: 1,
        durationUnit: DurationUnit.MONTH,
        price: 200,
        maxVisitsPerDay: 1,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/subscriptions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId: limitedCustomer.body.data.id,
        membershipPlanId: limitedPlan.body.data.id,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ customerId: limitedCustomer.body.data.id })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/attendance/check-out')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ customerId: limitedCustomer.body.data.id })
      .expect(200);

    const denied = await request(app.getHttpServer())
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ customerId: limitedCustomer.body.data.id })
      .expect(400);

    expect(denied.body.meta.denialReason).toBe(
      AccessDenialReason.VISIT_LIMIT_REACHED,
    );
  });

  it('lists today snapshot and customer attendance; enforces tenant isolation', async () => {
    const today = await request(app.getHttpServer())
      .get('/api/v1/attendance/today')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(today.body.data.todaysVisits.length).toBeGreaterThanOrEqual(1);

    const history = await request(app.getHttpServer())
      .get(`/api/v1/customers/${customerId}/attendance`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    expect(history.body.data.length).toBeGreaterThanOrEqual(1);

    await request(app.getHttpServer())
      .get(`/api/v1/attendance/${attendanceId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);
  });

  it('denies expired subscription by endDate', async () => {
    const customer5 = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Exp',
        lastName: 'Ired',
        email: `exp.s7.${suffix}@example.com`,
      })
      .expect(201);

    const sub = await request(app.getHttpServer())
      .post('/api/v1/subscriptions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId: customer5.body.data.id,
        membershipPlanId: planId,
        startDate: '2020-01-01',
      })
      .expect(201);

    await prisma.subscription.update({
      where: { id: sub.body.data.id },
      data: {
        endDate: new Date('2020-02-01'),
        status: SubscriptionStatus.ACTIVE,
      },
    });

    const denied = await request(app.getHttpServer())
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ customerId: customer5.body.data.id })
      .expect(400);

    expect(denied.body.meta.denialReason).toBe(
      AccessDenialReason.SUBSCRIPTION_EXPIRED,
    );
  });
});
