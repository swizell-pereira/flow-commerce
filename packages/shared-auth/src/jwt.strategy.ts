import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ErrorCode } from '@flowcommerce/shared-types';
import type { AuthenticatedUser, JwtPayload } from './types';
import { UserRole } from './types';

/**
 * Stateless JWT validation (shared secret with monolith).
 * Full user DB / tokenVersion checks remain on the API / auth-service.
 *
 * Reads JWT_SECRET from process.env (not ConfigService) so Nest DI works
 * when this package is linked via file: and would otherwise resolve a
 * different @nestjs/config instance than the host app.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET is required');
    }
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  validate(payload: JwtPayload): AuthenticatedUser {
    if (
      !payload?.sub ||
      !payload.tenantId ||
      !payload.role ||
      typeof payload.tokenVersion !== 'number'
    ) {
      throw new UnauthorizedException({
        message: 'Unauthorized',
        errorCode: ErrorCode.AUTH_UNAUTHORIZED,
      });
    }

    if (!Object.values(UserRole).includes(payload.role)) {
      throw new UnauthorizedException({
        message: 'Unauthorized',
        errorCode: ErrorCode.AUTH_UNAUTHORIZED,
      });
    }

    return {
      id: payload.sub,
      tenantId: payload.tenantId,
      role: payload.role,
      tokenVersion: payload.tokenVersion,
    };
  }
}
