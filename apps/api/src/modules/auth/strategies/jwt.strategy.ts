import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ErrorCode } from '../../../common/constants/error-codes';
import { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { JwtPayload } from '../../../common/interfaces/jwt-payload.interface';
import { UsersService } from '../../users/users.service';
import { AuthRemoteClient } from '../auth-remote.client';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly usersService: UsersService,
    private readonly authRemote: AuthRemoteClient,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('jwt.secret'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    if (this.authRemote.isEnabled()) {
      return this.authRemote.validateJwtUser(payload);
    }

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
      role: user.role,
      tokenVersion: user.tokenVersion,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      isActive: user.isActive,
    };
  }
}
