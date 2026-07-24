import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

export interface RequestContextStore {
  requestId: string;
  correlationId: string;
  method?: string;
  path?: string;
}

export const requestContext = new AsyncLocalStorage<RequestContextStore>();

export function getRequestId(): string | undefined {
  return requestContext.getStore()?.requestId;
}

export function getCorrelationId(): string | undefined {
  return requestContext.getStore()?.correlationId;
}

export function createRequestIds(
  incomingRequestId?: string,
  incomingCorrelationId?: string,
) {
  const requestId = incomingRequestId?.trim() || randomUUID();
  const correlationId = incomingCorrelationId?.trim() || requestId;
  return { requestId, correlationId };
}
