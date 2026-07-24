import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { ErrorCode } from '@flowcommerce/shared-types';

/**
 * Authenticates service-to-service calls via shared static key.
 * Never applied to end-user facing routes.
 *
 * Uses process.env so the guard works across file:-linked packages that may
 * resolve a different @nestjs/config than the host application.
 */
@Injectable()
export class InternalApiKeyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.INTERNAL_API_KEY;
    if (!expected) {
      throw new UnauthorizedException({
        message: 'Internal API key not configured',
        errorCode: ErrorCode.AUTH_UNAUTHORIZED,
      });
    }

    const request = context.switchToHttp().getRequest<Request>();
    const provided = request.header('x-internal-api-key');
    if (!provided || provided !== expected) {
      throw new UnauthorizedException({
        message: 'Invalid internal API key',
        errorCode: ErrorCode.AUTH_UNAUTHORIZED,
      });
    }
    return true;
  }
}
