import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';

@Injectable()
export class InternalApiKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('INTERNAL_API_KEY');
    if (!expected) {
      throw new UnauthorizedException({
        message: 'Internal API key not configured',
        errorCode: 'AUTH_UNAUTHORIZED',
      });
    }

    const request = context.switchToHttp().getRequest<Request>();
    const provided = request.header('x-internal-api-key');
    if (!provided || provided !== expected) {
      throw new UnauthorizedException({
        message: 'Invalid internal API key',
        errorCode: 'AUTH_UNAUTHORIZED',
      });
    }
    return true;
  }
}
