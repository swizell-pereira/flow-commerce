import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { CustomerStatus } from '@prisma/client';
import { UserRole } from '@flowcommerce/shared-auth';
import { SortOrder } from '../../common/dto/page-options.dto';
import { ErrorCode } from '../../common/constants/error-codes';
import { PrismaService } from '../../database/prisma.service';
import { SubscriptionClient } from '../../subscription/subscription.client';
import { CustomerAccessPolicy } from '../policies/customer-access.policy';
import { CustomerSearchService } from './customer-search.service';
import { CustomerValidationService } from './customer-validation.service';
import { CustomersService } from './customers.service';
import { DomainEventBus } from '../../messaging/domain-event.bus';

describe('CustomersService', () => {
  let service: CustomersService;
  let prisma: {
    customer: {
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      findFirst: jest.Mock;
      count: jest.Mock;
      findMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let subscriptionClient: { hasLive: jest.Mock };

  const owner = {
    id: 'owner-1',
    tenantId: 'tenant-1',
    role: UserRole.OWNER,
    tokenVersion: 0,
  };

  const customer = {
    id: 'cust-1',
    tenantId: 'tenant-1',
    firstName: 'Jane',
    lastName: 'Smith',
    email: 'jane@example.com',
    phone: '+919876543210',
    dateOfBirth: null,
    gender: null,
    address: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    medicalNotes: null,
    notes: null,
    profilePhotoUrl: null,
    status: CustomerStatus.ACTIVE,
    joinedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: 'owner-1',
    updatedBy: 'owner-1',
    deletedAt: null,
  };

  beforeEach(async () => {
    prisma = {
      customer: {
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        findMany: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    subscriptionClient = { hasLive: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CustomersService,
        CustomerValidationService,
        CustomerSearchService,
        CustomerAccessPolicy,
        { provide: PrismaService, useValue: prisma },
        {
          provide: DomainEventBus,
          useValue: { publish: jest.fn().mockResolvedValue(undefined) },
        },
        { provide: SubscriptionClient, useValue: subscriptionClient },
      ],
    }).compile();

    service = module.get(CustomersService);
    jest.clearAllMocks();
  });

  it('creates a customer', async () => {
    prisma.customer.findFirst.mockResolvedValue(null);
    prisma.customer.create.mockResolvedValue(customer);

    const result = await service.create(owner, {
      firstName: 'Jane',
      lastName: 'Smith',
      email: 'Jane@Example.com',
      phone: '+919876543210',
    });

    expect(result.email).toBe('jane@example.com');
    expect(result).not.toHaveProperty('deletedAt');
  });

  it('rejects duplicate email within tenant', async () => {
    prisma.customer.findFirst.mockResolvedValue(customer);

    await expect(
      service.create(owner as never, {
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane@example.com',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns not found for missing customer', async () => {
    prisma.customer.findFirst.mockResolvedValue(null);

    await expect(
      service.findOne(owner as never, 'missing'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('blocks delete when active subscriptions exist', async () => {
    prisma.customer.findFirst.mockResolvedValue(customer);
    subscriptionClient.hasLive.mockResolvedValue(true);

    await expect(
      service.softDelete(owner as never, 'cust-1'),
    ).rejects.toMatchObject({
      response: {
        errorCode: ErrorCode.CUSTOMER_HAS_ACTIVE_SUBSCRIPTIONS,
      },
    });
  });

  it('soft-deletes when no active subscriptions', async () => {
    const deleted = {
      ...customer,
      deletedAt: new Date(),
      status: CustomerStatus.INACTIVE,
      email: `jane@example.com__deleted__${customer.id}`,
    };
    prisma.customer.findFirst
      .mockResolvedValueOnce(customer)
      .mockResolvedValueOnce(deleted);
    subscriptionClient.hasLive.mockResolvedValue(false);
    prisma.customer.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.softDelete(owner, 'cust-1');
    expect(result.status).toBe(CustomerStatus.INACTIVE);
    expect(prisma.customer.updateMany).toHaveBeenCalled();
    expect(subscriptionClient.hasLive).toHaveBeenCalledWith(
      'tenant-1',
      'cust-1',
    );
  });

  it('forbids STAFF from deleting', async () => {
    await expect(
      service.softDelete({ ...owner, role: UserRole.STAFF }, 'cust-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('searches with pagination meta', async () => {
    prisma.$transaction.mockResolvedValue([1, [customer]]);

    const result = await service.findMany(owner, {
      page: 1,
      pageSize: 20,
      sortOrder: SortOrder.DESC,
      skip: 0,
      search: 'jane',
    });

    expect(result.data).toHaveLength(1);
    expect(result.meta?.total).toBe(1);
  });
});
