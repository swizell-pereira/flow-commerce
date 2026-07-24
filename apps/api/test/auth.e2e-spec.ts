import { ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor';
import { PrismaService } from '../src/database/prisma.service';
import { ErrorCode } from '../src/common/constants/error-codes';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const suffix = Date.now();
  const email = `auth.e2e.${suffix}@example.com`;
  const password = 'Password123!';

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
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email } });
    await prisma.tenant.deleteMany({ where: { email } });
    await app.close();
  });

  it('POST /api/v1/auth/register creates tenant admin and returns envelope', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        businessName: `Gym ${suffix}`,
        firstName: 'John',
        lastName: 'Doe',
        email,
        password,
      })
      .expect(201);

    expect(response.body.success).toBe(true);
    expect(response.body.data.accessToken).toEqual(expect.any(String));
    expect(response.body.data.user.email).toBe(email);
    expect(response.body.data.user.role).toBe('OWNER');
    expect(response.body.data.user).not.toHaveProperty('passwordHash');
    expect(response.body.data.user).not.toHaveProperty('tokenVersion');
    expect(response.body.meta).toEqual({});
  });

  it('POST /api/v1/auth/register rejects duplicate email', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        businessName: `Gym Dup ${suffix}`,
        firstName: 'Jane',
        lastName: 'Doe',
        email,
        password,
      })
      .expect(409);

    expect(response.body.success).toBe(false);
    expect(response.body.errorCode).toBe(ErrorCode.AUTH_EMAIL_EXISTS);
  });

  it('POST /api/v1/auth/register rejects weak passwords', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        businessName: 'Weak Gym',
        firstName: 'Weak',
        lastName: 'User',
        email: `weak.${suffix}@example.com`,
        password: 'password',
      })
      .expect(400);

    expect(response.body.success).toBe(false);
    expect(response.body.meta.validationErrors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Password must be at least 8 characters'),
      ]),
    );
  });

  it('POST /api/v1/auth/login returns token for valid credentials', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.accessToken).toEqual(expect.any(String));
  });

  it('POST /api/v1/auth/login rejects invalid credentials', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: 'WrongPass1!' })
      .expect(401);

    expect(response.body.success).toBe(false);
    expect(response.body.errorCode).toBe(ErrorCode.AUTH_INVALID_CREDENTIALS);
  });

  it('GET /api/v1/auth/me returns current user with bearer token', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);

    const token = login.body.data.accessToken as string;

    const response = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.email).toBe(email);
    expect(response.body.data).not.toHaveProperty('passwordHash');
    expect(response.body.data).not.toHaveProperty('tokenVersion');
  });

  it('GET /api/v1/auth/me rejects missing token', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .expect(401);

    expect(response.body.success).toBe(false);
    expect(response.body.errorCode).toBe(ErrorCode.AUTH_UNAUTHORIZED);
  });
});
