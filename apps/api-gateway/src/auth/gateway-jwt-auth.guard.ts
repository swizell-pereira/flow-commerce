import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { ErrorCode } from '@flowcommerce/shared-types';
import { IS_PUBLIC_KEY } from '@flowcommerce/shared-auth';
import type { Request } from 'express';

const PUBLIC_PATHS: Array<{ method: string; pattern: RegExp }> = [
  { method: 'POST', pattern: /^\/api\/v1\/auth\/login\/?$/ },
  { method: 'POST', pattern: /^\/api\/v1\/auth\/register\/?$/ },
];

@Injectable()
export class GatewayJwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublicMeta = this.reflector.getAllAndOverride<boolean>(
      IS_PUBLIC_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (isPublicMeta) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const path = (req.originalUrl ?? req.url).split('?')[0] ?? '';
    const method = req.method.toUpperCase();
    if (
      PUBLIC_PATHS.some((p) => p.method === method && p.pattern.test(path))
    ) {
      return true;
    }

    return super.canActivate(context);
  }

  handleRequest<TUser>(err: Error | null, user: TUser): TUser {
    if (err || !user) {
      throw (
        err ??
        new UnauthorizedException({
          message: 'Unauthorized',
          errorCode: ErrorCode.AUTH_UNAUTHORIZED,
        })
      );
    }
    return user;
  }
}
