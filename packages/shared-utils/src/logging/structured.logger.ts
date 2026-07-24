import { ConsoleLogger, Injectable, LogLevel, Scope } from '@nestjs/common';
import { getCorrelationId, getRequestId } from '../context/request-context';

let configuredServiceName = 'flow-commerce';

export function setLoggerServiceName(serviceName: string): void {
  configuredServiceName = serviceName;
}

export function getLoggerServiceName(): string {
  return configuredServiceName;
}

/**
 * JSON structured logger — one line per log for aggregation.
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
      service: configuredServiceName,
      context: this.context || undefined,
      requestId: getRequestId(),
      correlationId: getCorrelationId(),
      msg: typeof message === 'string' ? message : JSON.stringify(message),
    };

    void pidMessage;
    void formattedLogLevel;
    void contextMessage;
    void timestampDiff;

    return `${JSON.stringify(payload)}\n`;
  }
}
