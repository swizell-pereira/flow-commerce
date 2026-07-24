import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  DurationUnit,
  MembershipPlanStatus,
  SubscriptionStatus,
  UserRole,
} from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { ErrorCode } from '../src/common/constants/error-codes';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor';
import { PrismaService } from '../src/database/prisma.service';

describe('Membership Plans (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const suffix = Date.now();
  const ownerEmail = `owner.s4.${suffix}@example.com`;
  const staffEmail = `staff.s4.${suffix}@example.com`;
  const otherEmail = `owner2.s4.${suffix}@example.com`;
  const password = 'Password123!';
  let ownerToken = '';
  let staffToken = '';
  let otherToken = '';
  let planId = '';
  let tenantId = '';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalInterceptors(new ResponseInterceptor());
    await app.init();
    prisma = app.get(PrismaService);

    const owner = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        businessName: `Plan Gym ${suffix}`,
        firstName: 'Owner',
        lastName: 'One',
        email: ownerEmail,
        password,
      })
      .expect(201);
    ownerToken = owner.body.data.accessToken;
    tenantId = owner.body.data.user.tenantId;

    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Staff',
        lastName: 'User',
        email: staffEmail,
        password,
        role: UserRole.STAFF,
      })
      .expect(201);

    const staffLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: staffEmail, password })
      .expect(200);
    staffToken = staffLogin.body.data.accessToken;

    const other = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        businessName: `Other Plan Gym ${suffix}`,
        firstName: 'Owner',
        lastName: 'Two',
        email: otherEmail,
        password,
      })
      .expect(201);
    otherToken = other.body.data.accessToken;
  });

  afterAll(async () => {
    await prisma.subscription.deleteMany({ where: { tenantId } });
    await prisma.membershipPlan.deleteMany({ where: { tenantId } });
    await prisma.customer.deleteMany({ where: { tenantId } });
    await prisma.user.deleteMany({
      where: { email: { in: [ownerEmail, staffEmail, otherEmail] } },
    });
    await prisma.tenant.deleteMany({
      where: { email: { in: [ownerEmail, otherEmail] } },
    });
    await app.close();
  });

  it('creates a membership plan', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/membership-plans')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: `Gold ${suffix}`,
        description: 'Premium access',
        duration: 1,
        durationUnit: DurationUnit.MONTH,
        price: 999,
        joiningFee: 100,
        taxPercentage: 18,
        currency: 'INR',
      })
      .expect(201);

    planId = response.body.data.id;
    expect(response.body.data.status).toBe(MembershipPlanStatus.ACTIVE);
    expect(response.body.data.price).toBe('999');
  });

  it('rejects duplicate plan names', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/membership-plans')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: `Gold ${suffix}`,
        duration: 1,
        durationUnit: DurationUnit.MONTH,
        price: 500,
      })
      .expect(409);

    expect(response.body.errorCode).toBe(
      ErrorCode.MEMBERSHIP_PLAN_ALREADY_EXISTS,
    );
  });

  it('rejects invalid price', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/membership-plans')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: `Bad ${suffix}`,
        duration: 1,
        durationUnit: DurationUnit.MONTH,
        price: -10,
      })
      .expect(400);

    expect(response.body.success).toBe(false);
  });

  it('lists and filters plans', async () => {
    const response = await request(app.getHttpServer())
      .get(
        `/api/v1/membership-plans?search=Gold&status=ACTIVE&durationUnit=MONTH&minPrice=100&maxPrice=2000&sortBy=price`,
      )
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(response.body.data.length).toBeGreaterThanOrEqual(1);
    expect(response.body.meta.page).toBe(1);
  });

  it('updates a plan', async () => {
    const response = await request(app.getHttpServer())
      .patch(`/api/v1/membership-plans/${planId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ price: 1099, freezeAllowed: true, freezeDaysPerYear: 14 })
      .expect(200);

    expect(response.body.data.price).toBe('1099');
    expect(response.body.data.freezeAllowed).toBe(true);
  });

  it('enforces tenant isolation', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/membership-plans/${planId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);

    expect(response.body.errorCode).toBe(ErrorCode.MEMBERSHIP_PLAN_NOT_FOUND);
  });

  it('allows STAFF read but not write', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/membership-plans')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    const denied = await request(app.getHttpServer())
      .post('/api/v1/membership-plans')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: `Staff ${suffix}`,
        duration: 1,
        durationUnit: DurationUnit.WEEK,
        price: 200,
      })
      .expect(403);

    expect(denied.body.errorCode).toBe(ErrorCode.AUTH_FORBIDDEN);
  });

  it('blocks delete when plan has active subscriptions', async () => {
    const customer = await prisma.customer.create({
      data: {
        tenantId,
        firstName: 'Sub',
        lastName: 'User',
        email: `sub.s4.${suffix}@example.com`,
      },
    });

    await prisma.subscription.create({
      data: {
        tenantId,
        customerId: customer.id,
        membershipPlanId: planId,
        startDate: new Date(),
        endDate: new Date(Date.now() + 30 * 86400000),
        status: SubscriptionStatus.ACTIVE,
        planPrice: 999,
        joiningFee: 0,
        taxPercentage: 0,
        amountPaid: 999,
        currency: 'INR',
      },
    });

    const response = await request(app.getHttpServer())
      .delete(`/api/v1/membership-plans/${planId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(400);

    expect(response.body.errorCode).toBe(ErrorCode.MEMBERSHIP_PLAN_IN_USE);

    await prisma.subscription.updateMany({
      where: { membershipPlanId: planId },
      data: { status: SubscriptionStatus.CANCELLED },
    });
  });

  it('soft-deletes unused plans', async () => {
    const response = await request(app.getHttpServer())
      .delete(`/api/v1/membership-plans/${planId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(response.body.data.status).toBe(MembershipPlanStatus.INACTIVE);

    await request(app.getHttpServer())
      .get(`/api/v1/membership-plans/${planId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(404);
  });
});
