import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { ErrorCode } from '../../common/constants/error-codes';
import { SortOrder } from '../../common/dto/page-options.dto';
import { PrismaService } from '../../database/prisma.service';
import { AuthRemoteClient } from '../auth/auth-remote.client';
import { UsersService } from './users.service';

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('hashed'),
  compare: jest.fn(),
}));

describe('UsersService', () => {
  let service: UsersService;
  let prisma: {
    user: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const owner = {
    id: 'owner-1',
    tenantId: 'tenant-1',
    role: UserRole.OWNER,
    email: 'owner@example.com',
    firstName: 'Own',
    lastName: 'Er',
    tokenVersion: 0,
    isActive: true,
  };

  const staffUser = {
    id: 'staff-1',
    tenantId: 'tenant-1',
    firstName: 'Staff',
    lastName: 'Member',
    email: 'staff@example.com',
    passwordHash: 'hashed',
    role: UserRole.STAFF,
    isActive: true,
    emailVerified: false,
    lastLoginAt: null,
    tokenVersion: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    createdBy: null,
    updatedBy: null,
  };

  beforeEach(async () => {
    prisma = {
      user: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: AuthRemoteClient, useValue: { isEnabled: () => false } },
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(UsersService);
    jest.clearAllMocks();
  });

  it('creates a staff user for OWNER', async () => {
    prisma.user.findFirst.mockResolvedValueOnce(null);
    prisma.user.create.mockResolvedValue(staffUser);

    const result = await service.create(owner as never, {
      firstName: 'Staff',
      lastName: 'Member',
      email: 'staff@example.com',
      password: 'Password123!',
      role: UserRole.STAFF,
    });

    expect(bcrypt.hash).toHaveBeenCalled();
    expect(result.email).toBe('staff@example.com');
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('forbids STAFF from listing users', async () => {
    await expect(
      service.findMany(
        { ...owner, id: 'staff-1', role: UserRole.STAFF } as never,
        { page: 1, pageSize: 20, sortOrder: SortOrder.DESC, skip: 0 },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('prevents deleting the last OWNER', async () => {
    prisma.user.findFirst.mockResolvedValue({
      ...staffUser,
      id: 'owner-2',
      role: UserRole.OWNER,
    });
    prisma.user.count.mockResolvedValue(1);

    await expect(
      service.softDelete(owner as never, 'owner-2'),
    ).rejects.toMatchObject({
      response: { errorCode: ErrorCode.USER_LAST_OWNER },
    });
  });

  it('enforces tenant isolation on findOne', async () => {
    prisma.user.findFirst.mockResolvedValue(null);

    await expect(
      service.findOne(owner as never, 'missing-user'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects invalid assignable roles', async () => {
    await expect(
      service.create(owner as never, {
        firstName: 'X',
        lastName: 'Y',
        email: 'x@example.com',
        password: 'Password123!',
        role: UserRole.SUPER_ADMIN,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
