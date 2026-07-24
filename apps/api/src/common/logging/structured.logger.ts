import { ConsoleLogger, Injectable, LogLevel, Scope } from '@nestjs/common';
import {
  getCorrelationId,
  getRequestId,
} from '../context/request-context';

/**
 * JSON structured logger for Phase 3.
 * Ready to swap transport (pino / OTEL) without changing call sites that use Nest Logger.
 */
@Injectable({ scope: Scope.TRANSIENT })
export class StructuredLogger extends ConsoleLogger {
  protected formatMessage(
    logLevel: LogLevel,
    message: unknown,
    pidMessage: string,
    formattedLogLevel: string,
    contextMessage: string,
    timestampDiff: string,
  ): string {
    const payload = {
      level: logLevel,
      time: new Date().toISOString(),
      service: 'flow-commerce-api',
      context: this.context || undefined,
      requestId: getRequestId(),
      correlationId: getCorrelationId(),
      msg: typeof message === 'string' ? message : JSON.stringify(message),
    };

    // Keep Nest formatting args unused — we emit one JSON line.
    void pidMessage;
    void formattedLogLevel;
    void contextMessage;
    void timestampDiff;

    return `${JSON.stringify(payload)}\n`;
  }
}
