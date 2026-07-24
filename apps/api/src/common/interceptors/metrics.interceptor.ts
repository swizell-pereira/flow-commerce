import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { MetricsService } from '../../modules/metrics/metrics.service';

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly metrics: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const route = req.route?.path ?? req.path ?? 'unknown';
    const method = req.method;
    const end = this.metrics.httpRequestDurationSeconds.startTimer();

    return next.handle().pipe(
      tap({
        next: () => {
          const status = String(res.statusCode);
          this.metrics.httpRequestsTotal.inc({ method, route, status_code: status });
          end({ method, route, status_code: status });
        },
        error: () => {
          const status = String(res.statusCode || 500);
          this.metrics.httpRequestsTotal.inc({ method, route, status_code: status });
          end({ method, route, status_code: status });
        },
      }),
    );
  }
}
