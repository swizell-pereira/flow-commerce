import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  CustomerStatus,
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

describe('Customers (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const suffix = Date.now();
  const ownerEmail = `owner.c3.${suffix}@example.com`;
  const staffEmail = `staff.c3.${suffix}@example.com`;
  const otherEmail = `owner2.c3.${suffix}@example.com`;
  const password = 'Password123!';
  let ownerToken = '';
  let staffToken = '';
  let otherToken = '';
  let customerId = '';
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
        businessName: `Cust Gym ${suffix}`,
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
        businessName: `Other Gym ${suffix}`,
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
    await prisma.customer.deleteMany({
      where: {
        email: {
          contains: `c3.${suffix}`,
        },
      },
    });
    await prisma.user.deleteMany({
      where: { email: { in: [ownerEmail, staffEmail, otherEmail] } },
    });
    await prisma.tenant.deleteMany({
      where: { email: { in: [ownerEmail, otherEmail] } },
    });
    await app.close();
  });

  it('creates a customer', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Jane',
        lastName: 'Smith',
        email: `jane.c3.${suffix}@example.com`,
        phone: '+919876543210',
      })
      .expect(201);

    customerId = response.body.data.id;
    expect(response.body.data.status).toBe(CustomerStatus.ACTIVE);
    expect(response.body.data).not.toHaveProperty('deletedAt');
  });

  it('rejects duplicate email in tenant', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Jane',
        lastName: 'Dup',
        email: `jane.c3.${suffix}@example.com`,
      })
      .expect(409);

    expect(response.body.errorCode).toBe(ErrorCode.CUSTOMER_ALREADY_EXISTS);
  });

  it('validates phone numbers', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Bad',
        lastName: 'Phone',
        email: `badphone.c3.${suffix}@example.com`,
        phone: 'abc',
      })
      .expect(400);

    expect(response.body.success).toBe(false);
  });

  it('lists and searches customers with pagination', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/customers?search=jane&page=1&pageSize=10&sortBy=firstName')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.length).toBeGreaterThanOrEqual(1);
    expect(response.body.meta.page).toBe(1);
  });

  it('updates a customer', async () => {
    const response = await request(app.getHttpServer())
      .patch(`/api/v1/customers/${customerId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ notes: 'VIP member' })
      .expect(200);

    expect(response.body.data.notes).toBe('VIP member');
  });

  it('enforces tenant isolation', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/customers/${customerId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);

    expect(response.body.errorCode).toBe(ErrorCode.CUSTOMER_NOT_FOUND);
  });

  it('allows STAFF to create but not delete', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        firstName: 'Staff',
        lastName: 'Created',
        email: `staffcreated.c3.${suffix}@example.com`,
      })
      .expect(201);

    const denied = await request(app.getHttpServer())
      .delete(`/api/v1/customers/${created.body.data.id}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);

    expect(denied.body.errorCode).toBe(ErrorCode.AUTH_FORBIDDEN);
  });

  it('blocks delete when customer has active subscription', async () => {
    const plan = await prisma.membershipPlan.create({
      data: {
        tenantId,
        name: 'Monthly',
        duration: 30,
        durationUnit: 'DAY',
        price: 999,
      },
    });

    await prisma.subscription.create({
      data: {
        tenantId,
        customerId,
        membershipPlanId: plan.id,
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
      .delete(`/api/v1/customers/${customerId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(400);

    expect(response.body.errorCode).toBe(
      ErrorCode.CUSTOMER_HAS_ACTIVE_SUBSCRIPTIONS,
    );

    await prisma.subscription.updateMany({
      where: { customerId },
      data: { status: SubscriptionStatus.CANCELLED },
    });
  });

  it('soft-deletes customer without active subscriptions', async () => {
    const response = await request(app.getHttpServer())
      .delete(`/api/v1/customers/${customerId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(response.body.data.status).toBe(CustomerStatus.INACTIVE);

    await request(app.getHttpServer())
      .get(`/api/v1/customers/${customerId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(404);
  });

  it('rejects unauthorized access', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/customers')
      .expect(401);

    expect(response.body.errorCode).toBe(ErrorCode.AUTH_UNAUTHORIZED);
  });
});
