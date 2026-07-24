import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { DomainEventBus } from '../../common/events/domain-event.bus';
import { PrismaService } from '../../database/prisma.service';
import { AuthRemoteClient } from '../auth/auth-remote.client';
import { TenantsService } from './tenants.service';

describe('TenantsService', () => {
  let service: TenantsService;
  let prisma: {
    tenant: {
      findFirst: jest.Mock;
      update: jest.Mock;
      create: jest.Mock;
    };
  };

  const tenant = {
    id: 'tenant-1',
    name: 'FitZone',
    email: 'ops@fitzone.com',
    phone: null,
    address: null,
    timezone: 'Asia/Kolkata',
    currency: 'INR',
    logo: null,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    createdBy: null,
    updatedBy: null,
  };

  beforeEach(async () => {
    prisma = {
      tenant: {
        findFirst: jest.fn(),
        update: jest.fn(),
        create: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TenantsService,
        { provide: AuthRemoteClient, useValue: { isEnabled: () => false } },
        { provide: PrismaService, useValue: prisma },
        {
          provide: DomainEventBus,
          useValue: { publish: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    }).compile();

    service = module.get(TenantsService);
  });

  it('returns tenant profile', async () => {
    prisma.tenant.findFirst.mockResolvedValue(tenant);
    const result = await service.getById('tenant-1');
    expect(result.name).toBe('FitZone');
    expect(result).not.toHaveProperty('deletedAt');
  });

  it('throws when tenant missing', async () => {
    prisma.tenant.findFirst.mockResolvedValue(null);
    await expect(service.getById('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('updates tenant business fields', async () => {
    prisma.tenant.findFirst.mockResolvedValue(tenant);
    prisma.tenant.update.mockResolvedValue({
      ...tenant,
      name: 'New Name',
      phone: '999',
    });

    const result = await service.updateMe('tenant-1', 'user-1', {
      businessName: 'New Name',
      phone: '999',
    });

    expect(result.name).toBe('New Name');
    expect(prisma.tenant.update).toHaveBeenCalled();
  });
});
