import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, User, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { ErrorCode } from '../../common/constants/error-codes';
import { BCRYPT_SALT_ROUNDS } from '../../common/constants/password.constants';
import { PageDto } from '../../common/dto/page.dto';
import { ResponsePayload } from '../../common/interfaces/api-response.interface';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import {
  buildOrderBy,
  buildSearchFilter,
  notDeleted,
} from '../../common/utils/prisma-query.util';
import { isOwnerOrAdmin } from '../../common/utils/role-access.util';
import { throwIfUniqueConstraint } from '../../common/utils/prisma-errors.util';
import { uniqueSafeDeletedValue } from '../../common/utils/soft-delete.util';
import { updateTenantScoped } from '../../common/utils/tenant-write.util';
import { PrismaService } from '../../database/prisma.service';
import { AuthRemoteClient } from '../auth/auth-remote.client';
import { ASSIGNABLE_USER_ROLES, CreateUserDto } from './dto/create-user.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserQueryDto } from './dto/user-query.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { toUserResponseDto } from './mappers/user.mapper';

const USER_SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'firstName',
  'lastName',
  'email',
  'role',
] as const;

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly remote: AuthRemoteClient,
  ) {}

  async findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findFirst({
      where: {
        email: email.toLowerCase().trim(),
        ...notDeleted(),
      },
    });
  }

  async findById(id: string): Promise<User | null> {
    return this.prisma.user.findFirst({
      where: { id, ...notDeleted() },
    });
  }

  async findMany(
    actor: AuthenticatedUser,
    query: UserQueryDto,
    authHeader?: string,
  ): Promise<ResponsePayload<UserResponseDto[]>> {
    this.assertCanManageUsers(actor);
    if (this.remote.isEnabled()) {
      return this.remote.usersFindMany(
        {
          page: query.page ? String(query.page) : undefined,
          pageSize: query.pageSize ? String(query.pageSize) : undefined,
          sortBy: query.sortBy,
          sortOrder: query.sortOrder,
          search: query.search,
          role: query.role,
          isActive:
            query.isActive === undefined ? undefined : String(query.isActive),
        },
        authHeader,
      ) as Promise<ResponsePayload<UserResponseDto[]>>;
    }

    const search = buildSearchFilter(query.search, [
      'firstName',
      'lastName',
      'email',
    ]);

    const where: Prisma.UserWhereInput = {
      tenantId: actor.tenantId,
      ...notDeleted(),
      ...(query.role ? { role: query.role } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(search ?? {}),
    };

    const [total, users] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip: query.skip,
        take: query.pageSize,
        orderBy: buildOrderBy(
          query.sortBy,
          query.sortOrder,
          [...USER_SORT_FIELDS],
        ),
      }),
    ]);

    return PageDto.of(
      users.map((user) => toUserResponseDto(user)),
      query,
      total,
    );
  }

  async findOne(
    actor: AuthenticatedUser,
    userId: string,
    authHeader?: string,
  ): Promise<UserResponseDto> {
    if (this.remote.isEnabled()) {
      return this.remote.usersFindOne(
        userId,
        authHeader,
      ) as Promise<UserResponseDto>;
    }
    if (!this.canManageUsers(actor) && actor.id !== userId) {
      throw new ForbiddenException({
        message: 'You can only view your own profile',
        errorCode: ErrorCode.USER_FORBIDDEN,
      });
    }

    const user = await this.findTenantUser(actor.tenantId, userId);
    return toUserResponseDto(user);
  }

  async create(
    actor: AuthenticatedUser,
    dto: CreateUserDto,
    authHeader?: string,
  ): Promise<UserResponseDto> {
    if (this.remote.isEnabled()) {
      return this.remote.usersCreate(dto, authHeader) as Promise<UserResponseDto>;
    }
    this.assertCanManageUsers(actor);
    this.assertAssignableRole(dto.role);

    const email = dto.email.toLowerCase().trim();
    const existing = await this.findByEmail(email);
    if (existing) {
      throw new ConflictException({
        message: 'Email already exists',
        errorCode: ErrorCode.USER_EMAIL_EXISTS,
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);

    try {
      const user = await this.prisma.user.create({
        data: {
          tenantId: actor.tenantId,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          email,
          passwordHash,
          role: dto.role,
          createdBy: actor.id,
          updatedBy: actor.id,
        },
      });

      this.logger.log(
        `User created userId=${user.id} tenantId=${actor.tenantId} actorUserId=${actor.id}`,
      );

      return toUserResponseDto(user);
    } catch (error) {
      throwIfUniqueConstraint(
        error,
        'Email already exists',
        ErrorCode.USER_EMAIL_EXISTS,
      );
    }
  }

  async update(
    actor: AuthenticatedUser,
    userId: string,
    dto: UpdateUserDto,
    authHeader?: string,
  ): Promise<UserResponseDto> {
    if (this.remote.isEnabled()) {
      return this.remote.usersUpdate(
        userId,
        dto,
        authHeader,
      ) as Promise<UserResponseDto>;
    }
    this.assertCanManageUsers(actor);

    const user = await this.findTenantUser(actor.tenantId, userId);

    if (dto.role !== undefined) {
      this.assertAssignableRole(dto.role);
      if (user.role === UserRole.OWNER && dto.role !== UserRole.OWNER) {
        await this.assertNotLastOwner(actor.tenantId, userId);
      }
    }

    if (dto.isActive === false && user.role === UserRole.OWNER) {
      await this.assertNotLastOwner(actor.tenantId, userId);
    }

    const data: Record<string, unknown> = {
      updatedBy: actor.id,
    };

    if (dto.firstName !== undefined) data.firstName = dto.firstName.trim();
    if (dto.lastName !== undefined) data.lastName = dto.lastName.trim();
    if (dto.email !== undefined) data.email = dto.email.toLowerCase().trim();
    if (dto.role !== undefined) data.role = dto.role;
    if (dto.isActive !== undefined) {
      data.isActive = dto.isActive;
      if (dto.isActive === false) {
        data.tokenVersion = { increment: 1 };
      }
    }

    try {
      const updated = await updateTenantScoped<User>(this.prisma.user, {
        id: userId,
        tenantId: actor.tenantId,
        data,
        notFoundMessage: 'User not found',
        notFoundCode: ErrorCode.USER_NOT_FOUND,
      });

      this.logger.log(
        `User updated userId=${userId} tenantId=${actor.tenantId} actorUserId=${actor.id}`,
      );

      return toUserResponseDto(updated);
    } catch (error) {
      throwIfUniqueConstraint(
        error,
        'Email already exists',
        ErrorCode.USER_EMAIL_EXISTS,
      );
    }
  }

  async softDelete(
    actor: AuthenticatedUser,
    userId: string,
    authHeader?: string,
  ): Promise<UserResponseDto> {
    if (this.remote.isEnabled()) {
      return this.remote.usersDelete(
        userId,
        authHeader,
      ) as Promise<UserResponseDto>;
    }
    this.assertCanManageUsers(actor);

    const user = await this.findTenantUser(actor.tenantId, userId);

    if (user.role === UserRole.OWNER) {
      await this.assertNotLastOwner(actor.tenantId, userId);
    }

    if (user.id === actor.id) {
      throw new BadRequestException({
        message: 'You cannot delete your own account',
        errorCode: ErrorCode.BAD_REQUEST,
      });
    }

    const deleted = await updateTenantScoped<User>(this.prisma.user, {
      id: userId,
      tenantId: actor.tenantId,
      data: {
        deletedAt: new Date(),
        isActive: false,
        email: uniqueSafeDeletedValue(user.email, userId),
        tokenVersion: { increment: 1 },
        updatedBy: actor.id,
      },
      notFoundMessage: 'User not found',
      notFoundCode: ErrorCode.USER_NOT_FOUND,
    });

    this.logger.log(
      `User soft-deleted userId=${userId} tenantId=${actor.tenantId} actorUserId=${actor.id}`,
    );

    return toUserResponseDto(deleted);
  }

  async resetPassword(
    actor: AuthenticatedUser,
    userId: string,
    dto: ResetPasswordDto,
    authHeader?: string,
  ): Promise<{ message: string }> {
    if (this.remote.isEnabled()) {
      return this.remote.usersResetPassword(userId, dto, authHeader) as Promise<{
        message: string;
      }>;
    }
    this.assertCanManageUsers(actor);
    await this.findTenantUser(actor.tenantId, userId);

    const passwordHash = await bcrypt.hash(
      dto.newPassword,
      BCRYPT_SALT_ROUNDS,
    );

    await updateTenantScoped<User>(this.prisma.user, {
      id: userId,
      tenantId: actor.tenantId,
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
        updatedBy: actor.id,
      },
      notFoundMessage: 'User not found',
      notFoundCode: ErrorCode.USER_NOT_FOUND,
    });

    this.logger.log(
      `Password reset userId=${userId} tenantId=${actor.tenantId} actorUserId=${actor.id}`,
    );

    return { message: 'Password reset successfully' };
  }

  private async findTenantUser(
    tenantId: string,
    userId: string,
  ): Promise<User> {
    const user = await this.prisma.user.findFirst({
      where: {
        id: userId,
        tenantId,
        ...notDeleted(),
      },
    });

    if (!user) {
      throw new NotFoundException({
        message: 'User not found',
        errorCode: ErrorCode.USER_NOT_FOUND,
      });
    }

    return user;
  }

  private async assertNotLastOwner(
    tenantId: string,
    userId: string,
  ): Promise<void> {
    const ownerCount = await this.prisma.user.count({
      where: {
        tenantId,
        role: UserRole.OWNER,
        ...notDeleted(),
        isActive: true,
      },
    });

    const target = await this.prisma.user.findFirst({
      where: { id: userId, tenantId, ...notDeleted() },
    });

    if (target?.role === UserRole.OWNER && ownerCount <= 1) {
      throw new BadRequestException({
        message: 'Cannot remove or demote the last OWNER of a tenant',
        errorCode: ErrorCode.USER_LAST_OWNER,
      });
    }
  }

  private assertAssignableRole(role: UserRole): void {
    if (
      !(ASSIGNABLE_USER_ROLES as readonly UserRole[]).includes(role)
    ) {
      throw new BadRequestException({
        message: 'Invalid role for staff invitation',
        errorCode: ErrorCode.USER_INVALID_ROLE,
      });
    }
  }

  private canManageUsers(actor: AuthenticatedUser): boolean {
    return isOwnerOrAdmin(actor);
  }

  private assertCanManageUsers(actor: AuthenticatedUser): void {
    if (!this.canManageUsers(actor)) {
      throw new ForbiddenException({
        message: 'Only OWNER or ADMIN can manage users',
        errorCode: ErrorCode.USER_FORBIDDEN,
      });
    }
  }
}
