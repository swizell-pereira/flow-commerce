import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import {
  createRequestIds,
  requestContext,
} from '../context/request-context';

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const { requestId, correlationId } = createRequestIds(
      headerValue(req.headers['x-request-id']),
      headerValue(req.headers['x-correlation-id']),
    );

    res.setHeader('x-request-id', requestId);
    res.setHeader('x-correlation-id', correlationId);

    requestContext.run(
      {
        requestId,
        correlationId,
        method: req.method,
        path: req.originalUrl,
      },
      () => next(),
    );
  }
}

function headerValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}
