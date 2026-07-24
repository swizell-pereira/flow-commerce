import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserRole } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { ErrorCode } from '../src/common/constants/error-codes';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor';
import { PrismaService } from '../src/database/prisma.service';

describe('Tenants & Users (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const suffix = Date.now();
  const ownerEmail = `owner.s2.${suffix}@example.com`;
  const staffEmail = `staff.s2.${suffix}@example.com`;
  const password = 'Password123!';
  let ownerToken = '';
  let staffToken = '';
  let staffUserId = '';
  let otherTenantToken = '';

  async function createApp() {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const nestApp = moduleFixture.createNestApplication();
    nestApp.setGlobalPrefix('api/v1');
    nestApp.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    nestApp.useGlobalFilters(new HttpExceptionFilter());
    nestApp.useGlobalInterceptors(new ResponseInterceptor());
    await nestApp.init();
    return nestApp;
  }

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);

    const ownerRegister = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        businessName: `Gym A ${suffix}`,
        firstName: 'Owner',
        lastName: 'One',
        email: ownerEmail,
        password,
      })
      .expect(201);

    ownerToken = ownerRegister.body.data.accessToken;

    const otherRegister = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        businessName: `Gym B ${suffix}`,
        firstName: 'Owner',
        lastName: 'Two',
        email: `owner2.s2.${suffix}@example.com`,
        password,
      })
      .expect(201);

    otherTenantToken = otherRegister.body.data.accessToken;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: {
        email: {
          in: [
            ownerEmail,
            staffEmail,
            `owner2.s2.${suffix}@example.com`,
          ],
        },
      },
    });
    await prisma.tenant.deleteMany({
      where: {
        email: {
          in: [ownerEmail, `owner2.s2.${suffix}@example.com`],
        },
      },
    });
    await app.close();
  });

  it('GET /tenants/me returns current tenant', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/tenants/me')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.name).toContain('Gym A');
  });

  it('PATCH /tenants/me updates tenant profile', async () => {
    const response = await request(app.getHttpServer())
      .patch('/api/v1/tenants/me')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ phone: '+911234567890', currency: 'USD' })
      .expect(200);

    expect(response.body.data.phone).toBe('+911234567890');
    expect(response.body.data.currency).toBe('USD');
  });

  it('POST /users creates a staff user', async () => {
    const response = await request(app.getHttpServer())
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

    staffUserId = response.body.data.id;
    expect(response.body.data.role).toBe('STAFF');
    expect(response.body.data).not.toHaveProperty('passwordHash');

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: staffEmail, password })
      .expect(200);

    staffToken = login.body.data.accessToken;
  });

  it('PATCH /users/:id updates user', async () => {
    const response = await request(app.getHttpServer())
      .patch(`/api/v1/users/${staffUserId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ firstName: 'Updated' })
      .expect(200);

    expect(response.body.data.firstName).toBe('Updated');
  });

  it('enforces role-based authorization for STAFF listing users', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);

    expect(response.body.errorCode).toBe(ErrorCode.AUTH_FORBIDDEN);
  });

  it('rejects unauthorized access without token', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/users')
      .expect(401);

    expect(response.body.errorCode).toBe(ErrorCode.AUTH_UNAUTHORIZED);
  });

  it('enforces tenant isolation', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/users/${staffUserId}`)
      .set('Authorization', `Bearer ${otherTenantToken}`)
      .expect(404);

    expect(response.body.errorCode).toBe(ErrorCode.USER_NOT_FOUND);
  });

  it('rejects validation failures on create user', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firstName: 'Bad',
        lastName: 'Pass',
        email: `bad.${suffix}@example.com`,
        password: 'weak',
        role: UserRole.STAFF,
      })
      .expect(400);

    expect(response.body.success).toBe(false);
  });

  it('soft-deletes a user', async () => {
    const response = await request(app.getHttpServer())
      .delete(`/api/v1/users/${staffUserId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(response.body.data.id).toBe(staffUserId);

    await request(app.getHttpServer())
      .get(`/api/v1/users/${staffUserId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(404);
  });
});
