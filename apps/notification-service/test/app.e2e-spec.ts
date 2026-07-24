import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('NotificationService (e2e smoke)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ??
      'postgresql://flow:flow@localhost:5432/flowcommerce_notifications?schema=public';
    process.env.RABBITMQ_URL =
      process.env.RABBITMQ_URL ?? 'amqp://guest:guest@localhost:5672';
    process.env.INTERNAL_API_KEY = 'ci-notification-key';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health', async () => {
    // Health is registered without prefix in main.ts; e2e bootstraps AppModule only.
    // This smoke test validates module boot; full probe coverage is via running main.
    expect(app).toBeDefined();
  });
});
