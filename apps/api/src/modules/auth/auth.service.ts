import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

import { ErrorCode } from '../../common/constants/error-codes';
import { BCRYPT_SALT_ROUNDS } from '../../common/constants/password.constants';
import { JwtPayload } from '../../common/interfaces/jwt-payload.interface';
import { PrismaService } from '../../database/prisma.service';
import { UserResponseDto } from '../users/dto/user-response.dto';
import { toUserResponseDto } from '../users/mappers/user.mapper';
import { UsersService } from '../users/users.service';
import { AuthRemoteClient } from './auth-remote.client';
import { AuthTokensResponseDto } from './dto/auth-tokens-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly remote: AuthRemoteClient,
  ) {}

  async register(dto: RegisterDto): Promise<AuthTokensResponseDto> {
    if (this.remote.isEnabled()) {
      return this.remote.register(dto) as Promise<AuthTokensResponseDto>;
    }
    const email = dto.email.toLowerCase().trim();

    const existing = await this.usersService.findByEmail(email);
    if (existing) {
      this.logger.warn(`Registration failed: email already exists`);
      throw new ConflictException({
        message: 'Email already exists',
        errorCode: ErrorCode.AUTH_EMAIL_EXISTS,
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const tenant = await tx.tenant.create({
          data: {
            name: dto.businessName.trim(),
            email,
          },
        });

        const user = await tx.user.create({
          data: {
            tenantId: tenant.id,
            firstName: dto.firstName.trim(),
            lastName: dto.lastName.trim(),
            email,
            passwordHash,
            role: UserRole.OWNER,
          },
        });

        return { tenant, user };
      });

      const accessToken = await this.signAccessToken(result.user);

      this.logger.log(
        `Registration succeeded userId=${result.user.id} tenantId=${result.tenant.id}`,
      );

      return {
        accessToken,
        user: toUserResponseDto(result.user),
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        this.logger.warn('Registration failed: email already exists');
        throw new ConflictException({
          message: 'Email already exists',
          errorCode: ErrorCode.AUTH_EMAIL_EXISTS,
        });
      }

      this.logger.warn('Registration failed: unexpected error');
      throw error;
    }
  }

  async login(dto: LoginDto): Promise<AuthTokensResponseDto> {
    if (this.remote.isEnabled()) {
      return this.remote.login(dto) as Promise<AuthTokensResponseDto>;
    }
    const email = dto.email.toLowerCase().trim();
    const user = await this.usersService.findByEmail(email);

    if (!user) {
      this.logger.warn(`Login failed: invalid credentials`);
      throw new UnauthorizedException({
        message: 'Invalid credentials',
        errorCode: ErrorCode.AUTH_INVALID_CREDENTIALS,
      });
    }

    if (!user.isActive) {
      this.logger.warn(`Login failed: account disabled userId=${user.id}`);
      throw new UnauthorizedException({
        message: 'Account is disabled',
        errorCode: ErrorCode.AUTH_ACCOUNT_DISABLED,
      });
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      this.logger.warn(`Login failed: invalid credentials userId=${user.id}`);
      throw new UnauthorizedException({
        message: 'Invalid credentials',
        errorCode: ErrorCode.AUTH_INVALID_CREDENTIALS,
      });
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const accessToken = await this.signAccessToken(updatedUser);

    this.logger.log(
      `Login succeeded userId=${updatedUser.id} tenantId=${updatedUser.tenantId}`,
    );

    return {
      accessToken,
      user: toUserResponseDto(updatedUser),
    };
  }

  async me(userId: string, authHeader?: string): Promise<UserResponseDto> {
    if (this.remote.isEnabled()) {
      return this.remote.me(authHeader) as Promise<UserResponseDto>;
    }
    const user = await this.usersService.findById(userId);

    if (!user || !user.isActive) {
      throw new NotFoundException({
        message: 'User not found',
        errorCode: ErrorCode.NOT_FOUND,
      });
    }

    return toUserResponseDto(user);
  }

  private signAccessToken(user: User): Promise<string> {
    const payload: JwtPayload = {
      sub: user.id,
      tenantId: user.tenantId,
      role: user.role,
      tokenVersion: user.tokenVersion,
    };

    return this.jwtService.signAsync(payload);
  }
}
