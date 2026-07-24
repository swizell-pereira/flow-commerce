import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import {
  type AuthenticatedUser,
  type JwtPayload,
  UserRole,
} from '@flowcommerce/shared-auth';
import { ErrorCode } from '@flowcommerce/shared-types';
import { UsersService } from '../../users/users.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const user = await this.usersService.findById(payload.sub);

    if (!user) {
      throw new UnauthorizedException({
        message: 'Unauthorized',
        errorCode: ErrorCode.AUTH_UNAUTHORIZED,
      });
    }

    if (!user.isActive) {
      throw new UnauthorizedException({
        message: 'Account is disabled',
        errorCode: ErrorCode.AUTH_ACCOUNT_DISABLED,
      });
    }

    if (user.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException({
        message: 'Token has been revoked',
        errorCode: ErrorCode.AUTH_INVALID_TOKEN,
      });
    }

    if (user.tenantId !== payload.tenantId || user.role !== payload.role) {
      throw new UnauthorizedException({
        message: 'Token claims are invalid',
        errorCode: ErrorCode.AUTH_INVALID_TOKEN,
      });
    }

    return {
      id: user.id,
      tenantId: user.tenantId,
      role: user.role as UserRole,
      tokenVersion: user.tokenVersion,
    };
  }
}
