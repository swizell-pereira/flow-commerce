import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { App } from 'supertest/types';
import { createE2eApp } from './helpers/create-e2e-app';

describe('Observability (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    ({ app } = await createE2eApp());
  });

  afterAll(async () => {
    await app.close();
  });

  it('echoes x-request-id and x-correlation-id', async () => {
    const res = await request(app.getHttpServer())
      .get('/health')
      .set('x-request-id', 'req-test-1')
      .set('x-correlation-id', 'corr-test-1')
      .expect(200);

    expect(res.headers['x-request-id']).toBe('req-test-1');
    expect(res.headers['x-correlation-id']).toBe('corr-test-1');
  });

  it('exposes prometheus metrics', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);
    const res = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(res.text).toContain('http_requests_total');
    expect(res.headers['content-type']).toMatch(/text\/plain/);
  });
});
