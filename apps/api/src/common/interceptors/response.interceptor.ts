import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';
import {
  ApiSuccessResponse,
  ResponsePayload,
} from '../interfaces/api-response.interface';

@Injectable()
export class ResponseInterceptor<T>
  implements NestInterceptor<T, ApiSuccessResponse<T>>
{
  intercept(
    _context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiSuccessResponse<T>> {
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

  private isResponsePayload(
    payload: unknown,
  ): payload is ResponsePayload<T> {
    return (
      typeof payload === 'object' &&
      payload !== null &&
      'data' in payload &&
      Object.prototype.hasOwnProperty.call(payload, 'data')
    );
  }
}
