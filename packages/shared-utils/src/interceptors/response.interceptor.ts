import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type {
  ApiSuccessResponse,
  ResponsePayload,
} from '@flowcommerce/shared-types';
import { Request } from 'express';
import { Observable, map } from 'rxjs';

@Injectable()
export class ResponseInterceptor<T>
  implements NestInterceptor<T, ApiSuccessResponse<T> | T>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiSuccessResponse<T> | T> {
    if (context.getType() === 'http') {
      const req = context.switchToHttp().getRequest<Request>();
      if (req.path === '/metrics' || req.originalUrl?.startsWith('/metrics')) {
        return next.handle();
      }
      if (req.path === '/health' || req.path === '/ready') {
        return next.handle();
      }
    }

    return next.handle().pipe(
      map((payload) => {
        if (this.isResponsePayload(payload)) {
          return {
            success: true as const,
            data: payload.data,
            meta: payload.meta ?? {},
          };
        }

        return {
          success: true as const,
          data: payload,
          meta: {},
        };
      }),
    );
  }

  private isResponsePayload(payload: unknown): payload is ResponsePayload<T> {
    return (
      typeof payload === 'object' &&
      payload !== null &&
      'data' in payload &&
      Object.prototype.hasOwnProperty.call(payload, 'data')
    );
  }
}
