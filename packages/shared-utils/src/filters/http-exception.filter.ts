import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ErrorCode, type ApiErrorResponse } from '@flowcommerce/shared-types';
import { Request, Response } from 'express';
import {
  getCorrelationId,
  getRequestId,
} from '../context/request-context';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const requestId = getRequestId() ?? response.getHeader('x-request-id');
    const correlationId =
      getCorrelationId() ?? response.getHeader('x-correlation-id');

    const { status, message, errorCode, meta } =
      this.normalizeException(exception);

    const body: ApiErrorResponse = {
      success: false,
      message,
      errorCode,
      meta: {
        ...meta,
        path: request.url,
        method: request.method,
        timestamp: new Date().toISOString(),
        requestId,
        correlationId,
      },
    };

    const logPayload = {
      msg: 'http_exception',
      method: request.method,
      path: request.url,
      status,
      errorCode: errorCode ?? 'UNKNOWN',
      message,
      requestId,
      correlationId,
    };

    if (status >= 500) {
      this.logger.error(JSON.stringify(logPayload));
    } else {
      this.logger.warn(JSON.stringify(logPayload));
    }

    response.status(status).json(body);
  }

  private normalizeException(exception: unknown): {
    status: number;
    message: string;
    errorCode?: string;
    meta: Record<string, unknown>;
  } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        return {
          status,
          message: exceptionResponse,
          errorCode: this.mapStatusToErrorCode(status),
          meta: {},
        };
      }

      const payload = exceptionResponse as Record<string, unknown>;
      const message = this.extractMessage(payload);
      const errorCode =
        (typeof payload.errorCode === 'string' && payload.errorCode) ||
        this.mapStatusToErrorCode(status);

      const meta: Record<string, unknown> = {};
      if (payload.message && Array.isArray(payload.message)) {
        meta.validationErrors = payload.message;
      }
      if (typeof payload.denialReason === 'string') {
        meta.denialReason = payload.denialReason;
      }
      if (payload.data !== undefined) {
        meta.attendance = payload.data;
      }

      return { status, message, errorCode, meta };
    }

    this.logger.error(
      JSON.stringify({
        msg: 'unhandled_exception',
        requestId: getRequestId(),
        error:
          exception instanceof Error
            ? {
                name: exception.name,
                message: exception.message,
                stack: exception.stack,
              }
            : String(exception),
      }),
    );

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
      errorCode: ErrorCode.INTERNAL_ERROR,
      meta: {},
    };
  }

  private extractMessage(payload: Record<string, unknown>): string {
    const message = payload.message;

    if (Array.isArray(message)) {
      return 'Validation failed';
    }

    if (typeof message === 'string') {
      return message;
    }

    if (typeof payload.error === 'string') {
      return payload.error;
    }

    return 'Request failed';
  }

  private mapStatusToErrorCode(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return ErrorCode.BAD_REQUEST;
      case HttpStatus.UNAUTHORIZED:
        return ErrorCode.UNAUTHORIZED;
      case HttpStatus.FORBIDDEN:
        return ErrorCode.FORBIDDEN;
      case HttpStatus.NOT_FOUND:
        return ErrorCode.NOT_FOUND;
      case HttpStatus.CONFLICT:
        return ErrorCode.CONFLICT;
      case HttpStatus.UNPROCESSABLE_ENTITY:
        return ErrorCode.VALIDATION_FAILED;
      default:
        return ErrorCode.INTERNAL_ERROR;
    }
  }
}
