import {
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { ErrorCode } from '../../common/constants/error-codes';
import { PrismaService } from '../../database/prisma.service';
import { UsersService } from '../users/users.service';
import { AuthRemoteClient } from './auth-remote.client';
import { AuthService } from './auth.service';

jest.mock('bcrypt', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;
  let usersService: {
    findByEmail: jest.Mock;
    findById: jest.Mock;
  };
  let prisma: {
    $transaction: jest.Mock;
    user: { update: jest.Mock };
  };
  let jwtService: { signAsync: jest.Mock };

  const baseUser = {
    id: 'user-1',
    tenantId: 'tenant-1',
    firstName: 'John',
    lastName: 'Doe',
    email: 'john@example.com',
    passwordHash: 'hashed-password',
    role: UserRole.OWNER,
    isActive: true,
    emailVerified: false,
    lastLoginAt: null,
    tokenVersion: 0,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
  };

  beforeEach(async () => {
    usersService = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
    };
    prisma = {
      $transaction: jest.fn(),
      user: { update: jest.fn() },
    };
    jwtService = {
      signAsync: jest.fn().mockResolvedValue('access.token'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: AuthRemoteClient, useValue: { isEnabled: () => false } },
        { provide: PrismaService, useValue: prisma },
        { provide: UsersService, useValue: usersService },
        { provide: JwtService, useValue: jwtService },
      ],
    }).compile();

    service = module.get(AuthService);
    jest.clearAllMocks();
    (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-password');
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    jwtService.signAsync.mockResolvedValue('access.token');
  });

  describe('register', () => {
    const dto = {
      businessName: 'FitZone Gym',
      firstName: 'John',
      lastName: 'Doe',
      email: 'John@Example.com',
      password: 'Password123!',
    };

    it('creates tenant and admin user, returns token and safe user', async () => {
      usersService.findByEmail.mockResolvedValue(null);
      prisma.$transaction.mockImplementation(async (cb: (tx: unknown) => unknown) =>
        cb({
          tenant: {
            create: jest.fn().mockResolvedValue({
              id: 'tenant-1',
              name: 'FitZone Gym',
              email: 'john@example.com',
            }),
          },
          user: {
            create: jest.fn().mockResolvedValue(baseUser),
          },
        }),
      );

      const result = await service.register(dto);

      expect(bcrypt.hash).toHaveBeenCalledWith('Password123!', 12);
      expect(jwtService.signAsync).toHaveBeenCalledWith({
        sub: 'user-1',
        tenantId: 'tenant-1',
        role: UserRole.OWNER,
        tokenVersion: 0,
      });
      expect(result.accessToken).toBe('access.token');
      expect(result.user).toMatchObject({
        id: 'user-1',
        email: 'john@example.com',
        role: UserRole.OWNER,
      });
      expect(result.user).not.toHaveProperty('passwordHash');
      expect(result.user).not.toHaveProperty('tokenVersion');
    });

    it('throws AUTH_EMAIL_EXISTS when email is taken', async () => {
      usersService.findByEmail.mockResolvedValue(baseUser);

      await expect(service.register(dto)).rejects.toBeInstanceOf(
        ConflictException,
      );

      try {
        await service.register(dto);
      } catch (error) {
        const response = (error as ConflictException).getResponse() as {
          errorCode: string;
        };
        expect(response.errorCode).toBe(ErrorCode.AUTH_EMAIL_EXISTS);
      }

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    const dto = {
      email: 'john@example.com',
      password: 'Password123!',
    };

    it('returns token and safe user on success', async () => {
      usersService.findByEmail.mockResolvedValue(baseUser);
      prisma.user.update.mockResolvedValue({
        ...baseUser,
        lastLoginAt: new Date('2026-07-23'),
      });

      const result = await service.login(dto);

      expect(bcrypt.compare).toHaveBeenCalledWith(
        'Password123!',
        'hashed-password',
      );
      expect(result.accessToken).toBe('access.token');
      expect(result.user).not.toHaveProperty('passwordHash');
      expect(jwtService.signAsync).toHaveBeenCalledWith({
        sub: 'user-1',
        tenantId: 'tenant-1',
        role: UserRole.OWNER,
        tokenVersion: 0,
      });
    });

    it('throws AUTH_INVALID_CREDENTIALS when user is missing', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      await expect(service.login(dto)).rejects.toMatchObject({
        response: {
          errorCode: ErrorCode.AUTH_INVALID_CREDENTIALS,
        },
      });
    });

    it('throws AUTH_ACCOUNT_DISABLED when user is inactive', async () => {
      usersService.findByEmail.mockResolvedValue({
        ...baseUser,
        isActive: false,
      });

      await expect(service.login(dto)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );

      try {
        await service.login(dto);
      } catch (error) {
        const response = (error as UnauthorizedException).getResponse() as {
          errorCode: string;
        };
        expect(response.errorCode).toBe(ErrorCode.AUTH_ACCOUNT_DISABLED);
      }
    });

    it('throws AUTH_INVALID_CREDENTIALS when password is wrong', async () => {
      usersService.findByEmail.mockResolvedValue(baseUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      try {
        await service.login(dto);
        fail('expected UnauthorizedException');
      } catch (error) {
        const response = (error as UnauthorizedException).getResponse() as {
          errorCode: string;
        };
        expect(response.errorCode).toBe(ErrorCode.AUTH_INVALID_CREDENTIALS);
      }
    });
  });

  describe('me', () => {
    it('returns safe user profile', async () => {
      usersService.findById.mockResolvedValue(baseUser);

      const result = await service.me('user-1');

      expect(result.email).toBe('john@example.com');
      expect(result).not.toHaveProperty('passwordHash');
      expect(result).not.toHaveProperty('tokenVersion');
    });

    it('throws NotFound when user is missing or inactive', async () => {
      usersService.findById.mockResolvedValue(null);

      await expect(service.me('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
