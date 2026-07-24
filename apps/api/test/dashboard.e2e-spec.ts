import { INestApplication } from '@nestjs/common';
import {
  AccessStatus,
  DurationUnit,
  PaymentMethod,
  PaymentPurpose,
  PaymentStatus,
  Prisma,
  SubscriptionLifecycleEventType,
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

describe('Dashboard (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const suffix = Date.now();
  let ownerToken = '';
  let staffToken = '';
  let otherToken = '';
  let tenantId = '';
  let otherTenantId = '';
  let ownerEmail = '';
  let staffEmail = '';
  let otherEmail = '';
  let customerId = '';
  let planId = '';
  let subscriptionId = '';

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp());
    const fixture = await seedOwnerStaffAndPeerTenant(app, suffix, 'Dash');
    ownerToken = fixture.ownerToken;
    staffToken = fixture.staffToken;
    otherToken = fixture.otherToken;
    tenantId = fixture.tenantId;
    ownerEmail = fixture.ownerEmail;
    staffEmail = fixture.staffEmail;
    otherEmail = fixture.otherEmail;

    const otherMe = await request(app.getHttpServer())
      .get('/api/v1/tenants/me')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(200);
    otherTenantId = otherMe.body.data.id;

    const customer = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Dana',
        lastName: 'Dash',
        email: `dana.s8.${suffix}@example.com`,
      })
      .expect(201);
    customerId = customer.body.data.id;

    const plan = await request(app.getHttpServer())
      .post('/api/v1/membership-plans')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: `Dash Plan ${suffix}`,
        duration: 1,
        durationUnit: DurationUnit.MONTH,
        price: 1000,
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

    await prisma.payment.create({
      data: {
        tenantId,
        subscriptionId,
        customerId,
        amount: new Prisma.Decimal(1000),
        taxAmount: new Prisma.Decimal(0),
        totalAmount: new Prisma.Decimal(1000),
        paymentMethod: PaymentMethod.CASH,
        purpose: PaymentPurpose.PURCHASE,
        status: PaymentStatus.PAID,
        paidAt: new Date(),
        createdBy: null,
      },
    });

    await prisma.attendance.create({
      data: {
        tenantId,
        customerId,
        subscriptionId,
        checkInTime: new Date(),
        accessStatus: AccessStatus.ALLOWED,
        createdBy: null,
      },
    });

    // Peer tenant noise — must not leak into primary metrics
    const peerCustomer = await prisma.customer.create({
      data: {
        tenantId: otherTenantId,
        firstName: 'Peer',
        lastName: 'Leak',
        email: `peer.s8.${suffix}@example.com`,
      },
    });
    await prisma.payment.create({
      data: {
        tenantId: otherTenantId,
        subscriptionId: (
          await prisma.subscription.create({
            data: {
              tenantId: otherTenantId,
              customerId: peerCustomer.id,
              membershipPlanId: (
                await prisma.membershipPlan.create({
                  data: {
                    tenantId: otherTenantId,
                    name: `Peer Plan ${suffix}`,
                    duration: 1,
                    durationUnit: DurationUnit.MONTH,
                    price: new Prisma.Decimal(9999),
                  },
                })
              ).id,
              status: SubscriptionStatus.ACTIVE,
              startDate: new Date(),
              endDate: new Date(Date.now() + 30 * 86400000),
              planPrice: new Prisma.Decimal(9999),
              amountPaid: new Prisma.Decimal(9999),
            },
          })
        ).id,
        customerId: peerCustomer.id,
        amount: new Prisma.Decimal(9999),
        taxAmount: new Prisma.Decimal(0),
        totalAmount: new Prisma.Decimal(9999),
        paymentMethod: PaymentMethod.CASH,
        purpose: PaymentPurpose.PURCHASE,
        status: PaymentStatus.PAID,
        paidAt: new Date(),
      },
    });
  });

  afterAll(async () => {
    await prisma.attendanceEvent.deleteMany({
      where: { tenantId: { in: [tenantId, otherTenantId] } },
    });
    await prisma.attendance.deleteMany({
      where: { tenantId: { in: [tenantId, otherTenantId] } },
    });
    await prisma.financialEvent.deleteMany({
      where: { tenantId: { in: [tenantId, otherTenantId] } },
    });
    await prisma.invoice.deleteMany({
      where: { tenantId: { in: [tenantId, otherTenantId] } },
    });
    await prisma.payment.deleteMany({
      where: { tenantId: { in: [tenantId, otherTenantId] } },
    });
    await prisma.subscriptionLifecycleEvent.deleteMany({
      where: { tenantId: { in: [tenantId, otherTenantId] } },
    });
    await prisma.subscription.deleteMany({
      where: { tenantId: { in: [tenantId, otherTenantId] } },
    });
    await prisma.membershipPlan.deleteMany({
      where: { tenantId: { in: [tenantId, otherTenantId] } },
    });
    await prisma.customer.deleteMany({
      where: { tenantId: { in: [tenantId, otherTenantId] } },
    });
    await cleanupTenantUsers(prisma, [ownerEmail, staffEmail, otherEmail]);
    await app.close();
  });

  it('returns overview metrics for owner', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/dashboard/overview')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(res.body.data.totalCustomers).toBeGreaterThanOrEqual(1);
    expect(res.body.data.activeSubscriptions).toBeGreaterThanOrEqual(1);
    expect(Number(res.body.data.monthlyRevenue)).toBeGreaterThanOrEqual(1000);
    expect(res.body.data.todaysCheckIns).toBeGreaterThanOrEqual(1);
    expect(res.body.data.membersCurrentlyInside).toBeGreaterThanOrEqual(1);
    expect(res.body.data.timezone).toBeTruthy();
  });

  it('allows staff overview / members / attendance but blocks finance', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/dashboard/overview')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/dashboard/members')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/dashboard/attendance')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    const revenue = await request(app.getHttpServer())
      .get('/api/v1/dashboard/revenue')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);
    expect(revenue.body.errorCode).toBe(ErrorCode.AUTH_FORBIDDEN);

    await request(app.getHttpServer())
      .get('/api/v1/dashboard/subscriptions')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);
  });

  it('revenue respects date range and excludes peer tenant', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/dashboard/revenue')
      .query({ preset: 'this_month' })
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(Number(res.body.data.totalRevenue)).toBe(1000);
    expect(res.body.data.paymentCount).toBe(1);
    expect(res.body.data.timeline.length).toBeGreaterThan(0);
  });

  it('custom date range filtering works', async () => {
    const far = await request(app.getHttpServer())
      .get('/api/v1/dashboard/revenue')
      .query({ from: '2020-01-01', to: '2020-01-02' })
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(far.body.data.totalRevenue).toBe('0');
    expect(far.body.data.range.preset).toBe('custom');
  });

  it('subscription analytics includes plan distribution', async () => {
    await prisma.subscriptionLifecycleEvent.create({
      data: {
        tenantId,
        subscriptionId,
        eventType: SubscriptionLifecycleEventType.RENEWED,
        toStatus: SubscriptionStatus.ACTIVE,
      },
    });

    const res = await request(app.getHttpServer())
      .get('/api/v1/dashboard/subscriptions')
      .query({ preset: 'this_year' })
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(res.body.data.active).toBeGreaterThanOrEqual(1);
    expect(res.body.data.planDistribution.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.renewalsInRange).toBeGreaterThanOrEqual(1);
  });

  it('empty attendance analytics for peer owner', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/dashboard/attendance')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(200);
    expect(res.body.data.todaysAttendance).toBe(0);
    expect(res.body.data.rangeAttendance).toBe(0);
  });
});
