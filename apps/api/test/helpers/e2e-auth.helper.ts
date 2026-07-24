import { UserRole } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';

export interface TenantFixture {
  ownerToken: string;
  staffToken: string;
  otherToken: string;
  tenantId: string;
  ownerEmail: string;
  staffEmail: string;
  otherEmail: string;
  password: string;
}

/**
 * Registers two tenants (isolation peer) and a STAFF user on the primary tenant.
 */
export async function seedOwnerStaffAndPeerTenant(
  app: INestApplication<App>,
  suffix: string | number,
  label = 'Gym',
): Promise<TenantFixture> {
  const password = 'Password123!';
  const ownerEmail = `owner.${label.toLowerCase()}.${suffix}@example.com`;
  const staffEmail = `staff.${label.toLowerCase()}.${suffix}@example.com`;
  const otherEmail = `owner2.${label.toLowerCase()}.${suffix}@example.com`;

  const owner = await request(app.getHttpServer())
    .post('/api/v1/auth/register')
    .send({
      businessName: `${label} ${suffix}`,
      firstName: 'Owner',
      lastName: 'One',
      email: ownerEmail,
      password,
    })
    .expect(201);

  await request(app.getHttpServer())
    .post('/api/v1/users')
    .set('Authorization', `Bearer ${owner.body.data.accessToken}`)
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

  const other = await request(app.getHttpServer())
    .post('/api/v1/auth/register')
    .send({
      businessName: `Other ${label} ${suffix}`,
      firstName: 'Owner',
      lastName: 'Two',
      email: otherEmail,
      password,
    })
    .expect(201);

  return {
    ownerToken: owner.body.data.accessToken,
    staffToken: staffLogin.body.data.accessToken,
    otherToken: other.body.data.accessToken,
    tenantId: owner.body.data.user.tenantId,
    ownerEmail,
    staffEmail,
    otherEmail,
    password,
  };
}

export async function cleanupTenantUsers(
  prisma: {
    user: { deleteMany: (args: unknown) => Promise<unknown> };
    tenant: { deleteMany: (args: unknown) => Promise<unknown> };
  },
  emails: string[],
): Promise<void> {
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.tenant.deleteMany({ where: { email: { in: emails } } });
}
